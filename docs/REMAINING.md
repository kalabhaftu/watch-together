# Remaining work

All product features remain to be implemented. Dependencies follow the order in [ROADMAP.md](ROADMAP.md).

| Milestone | Priority | Work and dependency |
| --- | --- | --- |
| 0 | High | Verify toolchain, local infrastructure, checks, branding and version compatibility |
| 1 | High | Apply and verify the generated PostgreSQL/Drizzle identity migration, then implement secure accounts, email verification, sessions, profiles, API validation/OpenAPI, and responsive web UI; Docker/database runtime remains unverified |
| 2 | High | Rooms, authorization, messaging and social; depends on accounts |
| 3 | High | Playback, synchronization and real-time media; depends on rooms |
| 4 | Medium | Library, processing and isolated shared browser; depends on media foundation |
| 5 | High | Windows Tauri client; source shell started, but package/native build and product features depend on lockfiles, shared backend and web-first capabilities |
| 6 | High | Flutter Android client; depends on shared backend and web-first capabilities |
| 7–8 | High | Parity, operational hardening, accessibility, testing and release; depends on preceding phases |
