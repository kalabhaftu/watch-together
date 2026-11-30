# Issues

| ID | Severity | Platform | Description and reproduction | Expected / actual | Cause / resolution | Status |
| --- | --- | --- | --- | --- | --- | --- |
| FND-001 | Medium | Windows development | `pnpm add -Dw turbo@2.11.13` downloads a 22.8 MB Windows binary | Dependency installs / prior transfers delivered less than 1 MB in 120 seconds | Registry bandwidth is very low; retry when throughput improves, then verify Turbo tasks | Open |
| FND-002 | High | API development | Initial workspace install reset against npmjs; retry with low concurrency and pnpm cache | Dependencies install and tests run / install later succeeded; API build, tests and HTTP route verified | Resolved for current API versions; repeat normal frozen install in CI and when dependencies change | Resolved |
| FND-003 | High | Web development | `pnpm install --lockfile-only` must resolve pinned Next.js, React, Tailwind and Hugeicons packages | Frozen lockfile and web build / web dependencies resolved; web typecheck and Next production build passed on 2026-11-30 | Registry requests were slow and intermittent; lock resolution and local build are now complete | Resolved |

Core user features are still missing: accounts, rooms, chat and synchronized playback are not implemented. The web page currently reports service health only; see the feature matrix and roadmap for delivery status.
