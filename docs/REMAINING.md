# Remaining work

All product features remain to be implemented. Dependencies follow the order in [ROADMAP.md](ROADMAP.md).

| Milestone | Priority | Work and dependency |
| --- | --- | --- |
| 0 | High | Verify toolchain, local infrastructure, checks, branding and version compatibility |
| 1 | High | Apply and verify the PostgreSQL/Drizzle identity migration and account/email flows; register, verify, login/logout and read-only profile UI exist in source but are not database/email runtime-verified |
| 2 | High | Verify private room creation, membership, invite redemption and permissions against PostgreSQL; then add messaging and social features |
| 3 | High | Verify web/API playback snapshots, synchronization and queue against PostgreSQL and browsers; media remains browser-direct and platform-permission bound |
| 4 | Medium | Library, processing and isolated shared browser; depends on media foundation |
| 5 | High | Windows Tauri client; source shell started, but package/native build and product features depend on lockfiles, shared backend and web-first capabilities |
| 6 | High | Flutter Android client; depends on shared backend and web-first capabilities |
| 7–8 | High | Parity, operational hardening, accessibility, testing and release; depends on preceding phases |
