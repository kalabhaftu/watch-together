# Next steps

1. When Docker is available, start PostgreSQL, apply the generated identity migration, and verify `/health/ready`; the API must remain live but not ready without a database.
2. Implement registration, email verification, secure cookie sessions, login/logout and profiles with server-side validation and authorization; keep payment/subscription gates out of the product.
3. Add private room creation, invite redemption, membership and presence; then port synchronized playback and queue behavior from the OSS project into the versioned API contract.
4. Retry pinned Turbo 2.11.13 and verify the workspace pipeline (FND-001). Continue web-first; keep the desktop shell isolated until shared account and room contracts are stable. Rejoin `apps/desktop` to the pnpm workspace and generate its lockfiles when registry bandwidth allows.
5. Update status and commit each verified milestone. Do not mark database-dependent behavior complete until PostgreSQL-backed checks pass.
