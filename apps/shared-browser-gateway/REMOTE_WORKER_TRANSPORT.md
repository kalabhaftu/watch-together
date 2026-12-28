# Remote worker gateway transport

The normal gateway continues to use the session-network Neko alias for local workers. A remote lease contains a private IPv4 HTTPS origin and the enrolled worker's SHA-256 certificate fingerprint. The gateway verifies the CA, IP SAN and fingerprint on each connection. Its client certificate is separate from the supervisor's control certificate.

Set `SHARED_BROWSER_REMOTE_GATEWAY_CA_FILE`, `SHARED_BROWSER_REMOTE_GATEWAY_CERT_FILE`, and `SHARED_BROWSER_REMOTE_GATEWAY_KEY_FILE` together in the gateway process. Each must be an absolute path to a regular private file with mode `0600` or stricter. Mount them read-only if the gateway is containerized. The certificate must match the gateway fingerprint configured in the cloud bootstrap and be signed by the client CA trusted by the remote agent. The CA file here is the server CA used to sign the worker certificate. These values are optional for local-only workers. A remote lease fails closed when they are absent.

## Worker-side sidecar

The remote worker agent listens on its enrolled private IP and forwards only the fixed Neko operations, using a separate gateway client-certificate pin. It connects to `http://127.0.0.1:3181`, supplying the per-session private proxy token. The host-side endpoint must be a trusted sidecar, never a directly published Neko port.

Build the gateway package and image using the package instructions in [README.md](README.md). The same image contains `dist/apps/shared-browser-gateway/src/remote-neko-sidecar.js`. Before starting the remote worker agent, the operator service must start this entrypoint in a container and wait for its Docker health status to become healthy. Supply the session UUID as `SHARED_BROWSER_REMOTE_SIDECAR_SESSION_ID` and the mounted token path as `SHARED_BROWSER_REMOTE_SIDECAR_TOKEN_FILE`. The token must be the same canonical 32-byte base64url value in the worker agent's `nekoProxyTokenFile`. Use a read-only bind mount with mode `0600` and ownership readable by the image's `node` user (UID 1000). If necessary, provision a separate private copy with matching contents and appropriate ownership.

Use a dedicated operator-controlled bridge for host loopback publication, with host firewall rules restricting outbound traffic from the sidecar. The following illustrates the container configuration. Supply the image, UUID, private host token path and ingress network through the operator service. The service must manage container removal when the VM/session is retired.

```sh
docker run -d --name watch-remote-neko-sidecar \
  --network "$INGRESS_NETWORK" --publish 127.0.0.1:3181:3182 \
  --read-only --cap-drop ALL --security-opt no-new-privileges \
  --label com.watch.shared-browser.managed=trusted-v1 \
  --label com.watch.shared-browser.trusted-role=gateway \
  --label com.watch.shared-browser.gateway-contract=session-network-neko-alias-v1 \
  --env "SHARED_BROWSER_REMOTE_SIDECAR_SESSION_ID=$SESSION_ID" \
  --env SHARED_BROWSER_REMOTE_SIDECAR_TOKEN_FILE=/run/secrets/neko-proxy.token \
  --mount "type=bind,source=$TOKEN_FILE,target=/run/secrets/neko-proxy.token,readonly" \
  --health-cmd "node -e \"fetch('http://127.0.0.1:3182/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))\"" \
  "$GATEWAY_IMAGE" node dist/apps/shared-browser-gateway/src/remote-neko-sidecar.js
```

Set `SHARED_BROWSER_GATEWAY_CONTAINER_NAME=watch-remote-neko-sidecar` in the worker agent's Docker configuration. The existing worker runtime connects the sidecar, egress proxy and TURN containers to the internal per-session network and supplies the Neko alias. The sidecar resolves only `neko-<session-uuid>.shared-browser.internal:8080`. The egress and TURN services, Docker runtime and Chromium policy setup remain required. The image's default health check targets the normal gateway, so the sidecar must override it as shown. Keep the host publication on loopback. The health endpoint reports process liveness only.

The operator must provision this service and validate the complete network and certificate path before enabling cloud sessions. The command is a configuration example and has not been run against a cloud VM. No cloud resources are created by these instructions.
