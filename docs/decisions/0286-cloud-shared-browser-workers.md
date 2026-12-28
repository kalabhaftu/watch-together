# Cloud shared-browser workers

New shared-browser sessions use local Docker workers by default. Operators can explicitly configure a DigitalOcean, Hetzner or Scaleway fleet to provision one VM per session.

The supervisor persists reservations before requesting a VM. A short-lived enrollment token binds the worker certificate to the provider-assigned private address. Supervisor control and gateway media traffic use separate pinned client identities. A loopback-only Neko sidecar joins the isolated session network through the existing Docker worker runtime.

Cloud operation requires a prebuilt image, direct private routing, trusted TURN and egress services, and operator-managed certificate authorities. Cloud VMs can incur charges. Product access remains free and has no billing or subscription checks.

Cleanup retains the reservation until provider deletion is confirmed. Ambiguous provider operations require inventory review. Source checks do not verify cloud provisioning, network isolation, TURN or browser media. See [the image requirements](../../deploy/shared-browser/CLOUD_BOOTSTRAP_IMAGE.md) and [gateway transport setup](../../apps/shared-browser-gateway/REMOTE_WORKER_TRANSPORT.md).
