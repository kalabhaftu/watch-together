use std::{sync::Arc, time::Duration};

use base64::{engine::general_purpose::STANDARD, Engine};
use bytes::Bytes;
use http_body_util::Full;
use hyper::{
    body::Incoming,
    header::{self, HeaderMap, HeaderName, HeaderValue},
    server::conn::http1,
    service::service_fn,
    Method, Request, Response, StatusCode,
};
use hyper_util::rt::{TokioIo, TokioTimer};
use reqwest::{redirect::Policy, Client, Url};
use tokio::{
    io::copy_bidirectional,
    net::TcpListener,
    sync::{watch, OwnedSemaphorePermit, Semaphore},
    time::{sleep, timeout},
};

use crate::{api_transport::SharedBrowserGrant, ApiError};

const REQUEST_DEADLINE: Duration = Duration::from_secs(8);
const MAX_IDENTITY_BYTES: usize = 65_536;
const MAX_CONNECTIONS: usize = 32;
const WS_KEY: HeaderName = HeaderName::from_static("sec-websocket-key");
const WS_ACCEPT: HeaderName = HeaderName::from_static("sec-websocket-accept");
const WS_VERSION: HeaderName = HeaderName::from_static("sec-websocket-version");
const WS_PROTOCOL: HeaderName = HeaderName::from_static("sec-websocket-protocol");
const WS_EXTENSIONS: HeaderName = HeaderName::from_static("sec-websocket-extensions");

struct Bridge {
    client: Client,
    origin: Url,
    cookie: String,
    gateway_path: String,
    local_path: String,
    host: String,
    connections: Arc<Semaphore>,
}

pub(super) struct PreparedBridge {
    listener: TcpListener,
    bridge: Arc<Bridge>,
    url: String,
    lifetime: Duration,
}

pub(super) async fn prepare(
    grant: SharedBrowserGrant,
    room: &str,
    session: &str,
) -> Result<PreparedBridge, ApiError> {
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(|_| ApiError::response())?;
    let host = listener
        .local_addr()
        .map_err(|_| ApiError::response())?
        .to_string();
    let capability: String = rand::random::<[u8; 32]>()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    let gateway_path = format!("/shared-browser/rooms/{room}/sessions/{session}");
    let local_path = format!("/{capability}{gateway_path}");
    let url = format!("http://{host}{local_path}");
    // This client has no cookie store or overall timeout. The handshake is
    // separately bounded, and upgraded connections are tied to the grant lifetime.
    let client = Client::builder()
        .http1_only()
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(4))
        .build()
        .map_err(|_| ApiError::response())?;
    let bridge = Arc::new(Bridge {
        client,
        origin: grant.origin,
        cookie: grant.cookie,
        gateway_path,
        local_path,
        host,
        connections: Arc::new(Semaphore::new(MAX_CONNECTIONS)),
    });
    Ok(PreparedBridge {
        listener,
        bridge,
        url,
        lifetime: grant.lifetime,
    })
}

impl PreparedBridge {
    pub(super) fn url(&self) -> &str {
        &self.url
    }

    pub(super) fn run(self, mut stop: watch::Receiver<bool>, stop_tx: watch::Sender<bool>) {
        tokio::spawn(async move {
            let expires = sleep(self.lifetime);
            tokio::pin!(expires);
            loop {
                tokio::select! {
                    _ = stopped(&mut stop) => break,
                    _ = &mut expires => { let _ = stop_tx.send(true); break; },
                    accepted = self.listener.accept() => {
                        let Ok((socket, _)) = accepted else { break };
                        let Ok(permit) = self.bridge.connections.clone().try_acquire_owned() else { continue };
                        let bridge = self.bridge.clone();
                        let mut connection_stop = stop.clone();
                        tokio::spawn(async move {
                            let permit = Arc::new(permit);
                            let request_stop = connection_stop.clone();
                            let service = service_fn(move |request| {
                                handle(request, bridge.clone(), request_stop.clone(), permit.clone())
                            });
                            let mut builder = http1::Builder::new();
                            builder.keep_alive(false).max_buf_size(16_384)
                                .timer(TokioTimer::new()).header_read_timeout(Duration::from_secs(5));
                            let connection = builder.serve_connection(TokioIo::new(socket), service).with_upgrades();
                            tokio::select! {
                                _ = stopped(&mut connection_stop) => {},
                                _ = connection => {},
                            }
                        });
                    }
                }
            }
            let _ = stop_tx.send(true);
        });
    }
}

async fn stopped(stop: &mut watch::Receiver<bool>) {
    if !*stop.borrow() {
        let _ = stop.changed().await;
    }
}

fn single_header(headers: &HeaderMap, name: &HeaderName) -> Option<String> {
    let values = headers.get_all(name);
    let mut values = values.iter();
    let value = values.next()?.to_str().ok()?.to_owned();
    if values.next().is_some() {
        None
    } else {
        Some(value)
    }
}

fn header_has_token(headers: &HeaderMap, name: &HeaderName, token: &str) -> bool {
    single_header(headers, name).is_some_and(|value| {
        value
            .split(',')
            .any(|part| part.trim().eq_ignore_ascii_case(token))
    })
}

fn allowed_origin(origin: &str) -> bool {
    matches!(
        origin,
        "http://tauri.localhost" | "https://tauri.localhost" | "tauri://localhost"
    ) || (cfg!(debug_assertions)
        && matches!(origin, "http://127.0.0.1:3402" | "http://localhost:3402"))
}

fn response(
    status: StatusCode,
    body: impl Into<Bytes>,
    origin: Option<&str>,
) -> Response<Full<Bytes>> {
    let mut builder = Response::builder()
        .status(status)
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::REFERRER_POLICY, "no-referrer")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff");
    if let Some(origin) = origin {
        builder = builder
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin)
            .header(header::ACCESS_CONTROL_ALLOW_CREDENTIALS, "true")
            .header(header::VARY, "Origin");
    }
    builder
        .body(Full::new(body.into()))
        .expect("validated response headers")
}

fn valid_key(key: &str, size: usize) -> bool {
    STANDARD
        .decode(key)
        .is_ok_and(|decoded| decoded.len() == size && STANDARD.encode(decoded) == key)
}

async fn handle(
    mut request: Request<Incoming>,
    bridge: Arc<Bridge>,
    mut stop: watch::Receiver<bool>,
    permit: Arc<OwnedSemaphorePermit>,
) -> Result<Response<Full<Bytes>>, std::convert::Infallible> {
    let headers = request.headers();
    let host = single_header(headers, &header::HOST);
    let origin = single_header(headers, &header::ORIGIN);
    let Some(origin) = origin.filter(|origin| allowed_origin(origin)) else {
        return Ok(response(StatusCode::FORBIDDEN, "", None));
    };
    if host.as_deref() != Some(bridge.host.as_str())
        || request.uri().scheme().is_some()
        || request.uri().authority().is_some()
        || request.uri().query().is_some()
        || request.method() != Method::GET
        || headers.contains_key(header::TRANSFER_ENCODING)
        || headers
            .get(header::CONTENT_LENGTH)
            .is_some_and(|v| v != "0")
        || *stop.borrow()
    {
        return Ok(response(StatusCode::FORBIDDEN, "", None));
    }
    let path = request.uri().path();
    let whoami = path == format!("{}/api/whoami", bridge.local_path);
    let websocket = path == format!("{}/api/ws", bridge.local_path);
    if !whoami && !websocket {
        return Ok(response(StatusCode::NOT_FOUND, "", Some(&origin)));
    }
    let upstream_path = format!(
        "{}/api/{}",
        bridge.gateway_path,
        if whoami { "whoami" } else { "ws" }
    );
    let Ok(url) = bridge.origin.join(&upstream_path) else {
        return Ok(response(StatusCode::BAD_GATEWAY, "", Some(&origin)));
    };
    let gateway_origin = bridge.origin.as_str().trim_end_matches('/');
    let upstream = bridge
        .client
        .get(url)
        .header(header::ORIGIN, gateway_origin)
        .header(header::COOKIE, &bridge.cookie);
    if whoami {
        if headers.contains_key(header::UPGRADE) {
            return Ok(response(StatusCode::BAD_REQUEST, "", Some(&origin)));
        }
        let result = timeout(REQUEST_DEADLINE, async {
            let mut result = upstream.send().await.ok()?;
            if !result.status().is_success() {
                return None;
            }
            let mut body = Vec::new();
            while let Some(chunk) = result.chunk().await.ok()? {
                if body.len() + chunk.len() > MAX_IDENTITY_BYTES {
                    return None;
                }
                body.extend_from_slice(&chunk);
            }
            Some(body)
        })
        .await;
        return Ok(match result {
            Ok(Some(body)) => {
                let mut result = response(StatusCode::OK, body, Some(&origin));
                result.headers_mut().insert(
                    header::CONTENT_TYPE,
                    HeaderValue::from_static("application/json"),
                );
                result
            }
            _ => response(StatusCode::BAD_GATEWAY, "", Some(&origin)),
        });
    }

    if !header_has_token(headers, &header::CONNECTION, "upgrade")
        || !header_has_token(headers, &header::UPGRADE, "websocket")
        || single_header(headers, &WS_VERSION).as_deref() != Some("13")
        || headers.contains_key(&WS_PROTOCOL)
    {
        return Ok(response(StatusCode::BAD_REQUEST, "", Some(&origin)));
    }
    let Some(key) = single_header(headers, &WS_KEY).filter(|key| valid_key(key, 16)) else {
        return Ok(response(StatusCode::BAD_REQUEST, "", Some(&origin)));
    };
    let result = timeout(REQUEST_DEADLINE, async {
        let result = upstream
            .header(header::CONNECTION, "Upgrade")
            .header(header::UPGRADE, "websocket")
            .header(WS_VERSION, "13")
            .header(WS_KEY, key)
            .send()
            .await
            .ok()?;
        if result.status() != StatusCode::SWITCHING_PROTOCOLS
            || !header_has_token(result.headers(), &header::CONNECTION, "upgrade")
            || !header_has_token(result.headers(), &header::UPGRADE, "websocket")
            || result.headers().contains_key(&WS_PROTOCOL)
            || result.headers().contains_key(&WS_EXTENSIONS)
        {
            return None;
        }
        let accept = single_header(result.headers(), &WS_ACCEPT).filter(|v| valid_key(v, 20))?;
        let upgraded = result.upgrade().await.ok()?;
        Some((accept, upgraded))
    })
    .await;
    let Ok(Some((accept, upstream))) = result else {
        return Ok(response(StatusCode::BAD_GATEWAY, "", Some(&origin)));
    };
    let downstream = hyper::upgrade::on(&mut request);
    tokio::spawn(async move {
        let _permit = permit;
        let connected = tokio::select! {
            _ = stopped(&mut stop) => return,
            result = downstream => result,
        };
        if let Ok(connected) = connected {
            let mut downstream = TokioIo::new(connected);
            let mut upstream = upstream;
            tokio::select! {
                _ = stopped(&mut stop) => {},
                _ = copy_bidirectional(&mut downstream, &mut upstream) => {},
            }
        }
    });
    Ok(Response::builder()
        .status(StatusCode::SWITCHING_PROTOCOLS)
        .header(header::CONNECTION, "Upgrade")
        .header(header::UPGRADE, "websocket")
        .header(WS_ACCEPT, accept)
        .body(Full::new(Bytes::new()))
        .expect("validated upgrade headers"))
}
