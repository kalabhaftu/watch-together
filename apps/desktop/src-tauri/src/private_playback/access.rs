use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PlaybackAccess {
    capability: String,
    url: String,
    hls_url: Option<String>,
    original_available: bool,
}

impl PlaybackAccess {
    pub(super) fn new(capability: String, has_hls: bool, original_available: bool) -> Self {
        #[cfg(windows)]
        let url = format!("http://watch-private.localhost/{capability}");
        #[cfg(not(windows))]
        let url = format!("watch-private://localhost/{capability}");
        let hls_url = has_hls.then(|| format!("{url}/hls/master.m3u8"));
        Self {
            capability,
            url,
            hls_url,
            original_available,
        }
    }
}
