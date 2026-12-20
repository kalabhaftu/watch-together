# ADR 0074: Isolated shared-browser engine and security boundary

Date: 2026-12-20
Status: accepted for architecture; implementation and public exposure are gated on the security boundary below.

## Context

The master development prompt calls for an advanced shared cloud browser and requires evaluation of maintained open-source options before a custom build. The feature is not present in this repository. The reference `watchparty` repo has a working Neko-based flow, but its current Docker launcher grants `SYS_ADMIN`, mounts the host certificate directory read/write, and publishes per-container ports. Its gateway checks the room's VM assignment and a shared password but does not independently recheck Watch room membership. The bounded source search found no explicit private-network, cloud-metadata, DNS-rebinding, or controlled-egress protections. These implementation details are not safe to port unchanged.

## Open-source evaluation

| Project | Fit | Decision |
| --- | --- | --- |
| [Neko](https://github.com/m1k1o/neko) | Collaborative browser with WebRTC audio/video, keyboard and pointer control, control handoff, and a framework-free TypeScript client core. The `v3.2.0` release is Apache-2.0 and can embed its client core in another framework. | Use as the first browser/session engine candidate, pinned by release and image digest. It is not an isolation or authorization solution for Watch. |
| [Neko Rooms](https://github.com/m1k1o/neko-rooms) | Apache-2.0 room orchestration for Neko. Its published Compose file mounts `/var/run/docker.sock`; its current README still lists API bearer authentication and Kubernetes support as roadmap items. | Do not deploy unchanged as the public Watch control plane. Reuse only after an independent review or replace its orchestration boundary. |
| [Selkies](https://github.com/selkies-project/selkies) | MPL-2.0 remote Linux desktop streaming with browser, audio, keyboard/pointer input, and optional WebRTC. | Keep as a fallback streaming engine if Neko's client or process boundary cannot be isolated. It still needs Watch room and session orchestration. |
| [KasmVNC](https://github.com/kasmtech/KasmVNC) / Kasm Workspaces | KasmVNC is GPL-2.0 remote desktop streaming. Workspaces is a separate product with separate license terms; its current Community Edition is non-commercial. | Do not depend on the Workspaces control plane for the all-features-free Watch service. Revisit KasmVNC only if Neko cannot meet the embedded-client requirements and the licensing effect is accepted. |
| [Browserless](https://github.com/browserless/browserless) | Headless browser and automation service under SSPL-1.0 or commercial terms; it does not provide the shared remote UI, audio, or collaborative input needed here. | Not a fit for the shared-browser engine. |
| [BrowserBox](https://github.com/BrowserBox/BrowserBox) | The current product source was removed from the public repository in March 2026; current releases are proprietary/commercial. | Do not port or depend on it. |

## Decision

- Reuse the reference product flow where it helps: one explicit, disposable browser session per Watch room; start and stop controls; participant presence; one current controller; shared audio/video; and a view-only state for other members. Reimplement those workflows against Watch room contracts and current membership rules.
- Use Neko `v3.2.0` as the initial engine candidate and its framework-free `@m1k1o/neko` client core for Web integration. The Apache-2.0 package is pinned in the Web lockfile for the first client slice; the image and worker remain out of scope until the restricted runtime and supply-chain boundary are reviewed. Preserve Neko license and attribution notices if source files are copied or modified.
- Keep browser execution out of the API process, Next.js server, Tauri WebView, database, and Redis. A disposable browser workload must have no host file mounts, no Docker socket, no API/database/Redis/other-session route, no persistent profile, and strict CPU, memory, process, storage, and wall-clock limits. Use a non-root workload with dropped capabilities and a read-only root filesystem; if the Neko workload cannot run without privileged capabilities, use a stronger sandbox runtime or VM boundary instead of adding those capabilities to the shared host.
- Enforce outbound browsing through a dedicated egress gateway. The browser workload can connect only to that gateway and the narrowly required session/media endpoints. The gateway must resolve and validate every destination, reject non-global IPv4 and IPv6 addresses (including loopback, private, link-local, multicast, mapped, and metadata ranges), pin the validated address for the connection, and repeat validation for redirects and every new connection. Network policy must block direct DNS, QUIC, and proxy bypass. DNS rebinding defenses must be backed by network enforcement, not only URL parsing.
- Keep Neko's control API and session credentials behind a Watch-owned gateway. Do not give the browser client a provider admin token, long-lived room password, Docker credential, or internal service address. Watch API routes must check the current account and room membership on start, join, controller changes, and stop. Use short-lived, room- and session-scoped join credentials and invalidate them on room leave, ban, account deletion, session end, or ownership/security changes.
- Start with the room owner as controller. Other room members view without input; the owner explicitly hands control to one current member and can revoke it. Enforce this in the server-issued provider profile/permission and gateway, not only by hiding client controls.
- Disable clipboard transfer, file upload/download, microphone, webcam, persistent browser storage, and browser downloads by default. Support only user-initiated HTTP/HTTPS navigation; do not fetch or relay the destination URL from the Watch API.
- Keep the feature off by default behind a server-side flag until all session, egress, isolation, resource, revocation, and lifecycle gates are met. Set one session per room, a configured global session ceiling, account start limits, a maximum lifetime, and shutdown when the last authorized participant leaves past a short grace period. Establish numeric defaults only after benchmarking the pinned workload on the target Linux host.
- Host browser workloads on dedicated Linux container/VM compute with controlled public WebRTC reachability and a TURN fallback where direct UDP is unavailable. Vercel Functions and ephemeral serverless storage are not a runtime for these stateful containers. End-user access may remain free while operator capacity is capped; do not promise unlimited sessions without funded compute.

## Required security and runtime gates

Before exposing the feature publicly, verify the exact pinned browser image and runtime configuration. The security review must include private and loopback IP literals, IPv4/IPv6 mapped addresses, link-local and metadata destinations, DNS rebinding, redirects, direct DNS/QUIC bypass, access to the host and other containers, credentials in URLs/logs, browser-to-Neko localhost/control API access, controller changes, revoked membership with active sockets, session/container cleanup after crashes, resource exhaustion, and stale WebRTC credentials. Confirm that participant audio/video and controller input work through the selected gateway and firewall without opening broad host routes.

No test, migration, dependency, image, or runtime was added by this decision. The feature stays unimplemented until the control-plane API, sandbox supervisor, egress enforcement, lifecycle quotas, and Web client are implemented and reviewed as separate responsibilities.

## References

- [Neko v3.2.0 release notes](https://github.com/m1k1o/neko/releases/tag/v3.2.0)
- [Neko API and streaming model](https://neko.m1k1o.net/docs/v3/api)
- [Neko authentication and per-member permissions](https://neko.m1k1o.net/docs/v3/configuration/authentication)
- [Neko Docker deployment](https://neko.m1k1o.net/docs/v3/installation)
- [Neko Rooms Compose file](https://github.com/m1k1o/neko-rooms/blob/master/docker-compose.yml)
- [Selkies repository and license](https://github.com/selkies-project/selkies)
- [Kasm Workspaces license](https://docs.kasm.com/docs/develop/reference/license)
- [Browserless licensing](https://github.com/browserless/browserless)
- [BrowserBox source and licensing status](https://github.com/BrowserBox/BrowserBox)
