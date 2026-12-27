# Staging port and browser navigation

The VPS Web, API, shared-browser supervisor, gateway and egress services were updated on 2026-12-27. The API and initial Web release were built from the port at `df96279` with the shared-contract fix in `32889b7`. A subsequent Web release adds longer remote address-bar focus and key pacing. The gateway and egress images were built from the pinned local Node image without network access.

The original migration journal matched all 69 committed SQL hashes. A private database copy successfully applied migrations through 0091 before the live migration. The live migration completed with 92 journal entries. The pre-release custom-format backup is retained at `/opt/watch-release-staging.fEMr9oer/pre-port.dump` with mode 0600. Restoring it over a live database requires a separate decision because it would discard subsequent writes.

Web and API readiness returned 204 and 200. A Chromium Web UI session decoded 1280-pixel video over UDP TURN, navigated to the visible Example Domain page and stopped. A second-account browser received video, could not navigate before assignment, navigated after assignment and lost controls after revocation. The private worker HTTPS egress probe passed. The smoke resources were removed. Audible output and effective extension filtering remain unverified.

The Web navigation transport now holds keys and waits for the remote address bar to focus. Earlier runs lost leading characters and could open a search instead of the requested address.

The activation scripts retain previous service overrides and containers for rollback. The current Web release is `/opt/watch-release-staging.ZYX2rAed/release/apps/web`. The API and supervisor use `/opt/watch-release-staging.fEMr9oer`. The staging flag remains enabled for authorized room members, with no account allowlist.
