# Shared-browser supervisor

The managed uBlock Origin Lite policy also disables dashboard changes, filtering-mode changes, the picker and the zapper. These settings follow the [uBOL managed settings reference](https://github.com/uBlockOrigin/uBOL-home/wiki/Managed-settings). Extension file presence does not establish that the policy or filtering is effective in Chromium.

This private Node service implements the mTLS control plane for short-lived Neko browser workers. API clients can start, update controller state, and stop sessions. The gateway can request a short-lived lease only while the recorded worker passes Docker and Neko health checks.

The staging stack has passed worker, gateway, TURN and Chromium navigation checks. The current source changes still need a coordinated release and staging verification. Effective filtering, audible output and comprehensive isolation remain open. Keep production access disabled until the gates below pass.

## Package commands

Run from the repository root after workspace dependencies are installed:

```powershell
pnpm --filter @watch/shared-browser-supervisor typecheck
pnpm --filter @watch/shared-browser-supervisor build
pnpm --filter @watch/shared-browser-supervisor start
```

`start` requires a Linux host, an already-present Neko Chromium 3.2.0 image at the pinned digest, rootless Docker with the `runsc` runtime, and the dedicated service configuration in the root `.env.example`. The supervisor does not pull images. It binds only to a configured private or loopback IP and requires distinct API and gateway mTLS certificate fingerprints.

## Runtime contract

- Session state is atomically persisted in a private file. Terminal records without a worker or token are retained for at least 24 hours, then eligible for hourly pruning. This preserves the replay guard for the maximum session lifetime. A process lock prevents two supervisor instances from sharing the file. If the service crashes, first verify its recorded PID has exited, then remove the stale lock file before restarting.
- Each Neko worker gets a private, non-attachable Docker bridge containing only that worker and the named Watch gateway, DNS-pinned egress proxy, and TURN containers. The gateway container must listen on its container interface and publish its public-facing listener only on host loopback.
- Chromium receives a per-session managed policy through a read-only named volume. The policy mandates `http://egress.shared-browser.internal:3128` and overrides Chromium's implicit loopback/link-local proxy bypass, so those requests also reach the egress policy. It disables site microphone and camera capture, blocks local file URLs and file selection dialogs, and blocks downloads. Chrome environment variables alone are not treated as egress enforcement.
- The managed policy force-installs uBlock Origin Lite (the Manifest V3 uBlock Origin build) and SponsorBlock from the Chrome Web Store, allowlists only those extension IDs, and blocks all other extensions. It also pins uBlock Origin Lite to the `optimal` filtering mode and disables its first-run page. Classic uBlock Origin is Manifest V2 and is not available on current Chromium. The worker must reach the Chrome Web Store update service through the egress proxy at session start; extension installation and filtering behavior have not been verified against a running Neko worker.
- The supervisor creates time-bounded Coturn REST credentials from the private static-auth secret. Worker lifetime is capped at 24 hours, the default capacity is one worker, and the supported hard maximum is three.
- Cleanup remains retryable until Docker confirms container, network, and policy-volume removal. A failed cleanup keeps the session in a capacity-counted stopping state.
- Worker startup failures log a fixed stage name and, when available, a numeric Docker status to the supervisor journal. HTTP responses remain generic. The log omits Docker response bodies, URLs, and credentials.

## Required deployment gates

The repository does not yet include a deployment bundle for the trusted gateway, DNS-pinning egress proxy, and Coturn containers. The supervisor checks container names, health, labels, exact per-session network membership, and its proxy-policy URL. The egress label is only a deployment trust marker: it does not prove DNS pinning, destination blocks, or host firewall rules.

When that deployment bundle is added, the service containers must use `com.watch.shared-browser.managed=trusted-v1` and a matching `com.watch.shared-browser.trusted-role` (`gateway`, `egress-proxy`, or `turn`). The gateway also needs `com.watch.shared-browser.gateway-contract=session-network-neko-alias-v1`; the egress container needs `com.watch.shared-browser.egress-policy=dns-pinned-proxy-only-v1` and `com.watch.shared-browser.egress-url=http://egress.shared-browser.internal:3128`; Coturn needs `com.watch.shared-browser.turn-policy=rest-auth-bounded-relay-v1`. These labels identify configured services; they are not proof that their implementations or host network policy are safe.

Before enabling the feature, deploy and independently verify the rootless Docker/runsc host, gateway container bind and loopback-only host publication, proxy DNS pinning and private/metadata destination blocks, Coturn REST-secret agreement and relay-only firewall path, per-session network cleanup, current membership/revocation behavior, expiry recovery, and WebRTC joins. Do not treat a passing typecheck as runtime support.
