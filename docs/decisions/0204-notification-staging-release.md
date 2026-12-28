# Notification staging release

The API and Web source at d412fff was copied into an isolated release directory on the VPS and built successfully. The release does not include an active media worker. The existing processing flag remains disabled.

A private PostgreSQL custom-format backup was created and its archive listing validated. The migration journal advanced from 92 to 94 entries after applying the additive migrations 0092 and 0093. No database restore was performed.

The execution environment rejected the service-activation commands. Read-only inspection confirmed the prior API and Web release paths remain active, with readiness 200 and 204. Nginx and the shared-browser supervisor were active. No new service override was installed.

The staged release and private backup paths are recorded in the VPS handoff. Activate only when the environment permits the service change, retaining prior overrides for rollback. Verify notification preferences and credential-change alerts after activation. Media-completion delivery also requires a deployed and verified processing worker. Do not restore the backup over subsequent writes without a separate recovery decision.
