# Issues

| ID | Severity | Platform | Description and reproduction | Expected / actual | Cause / resolution | Status |
| --- | --- | --- | --- | --- | --- | --- |
| FND-001 | Medium | Windows development | `pnpm add -Dw turbo@2.11.13` downloads a 22.8 MB Windows binary | Dependency installs / prior transfers delivered less than 1 MB in 120 seconds | Registry bandwidth is very low; retry when throughput improves, then verify Turbo tasks | Open |
| FND-002 | High | API development | Initial workspace install reset against npmjs; retry with low concurrency and pnpm cache | Dependencies install and tests run / install later succeeded; API build, tests and HTTP route verified | Resolved for current API versions; repeat normal frozen install in CI and when dependencies change | Resolved |
| FND-003 | High | Web development | `pnpm install --lockfile-only` must resolve pinned Next.js, React, Tailwind and Hugeicons packages | Frozen lockfile and web build / first resolution timed out or reset; a low-concurrency retry is active | Registry requests are slow and intermittent; complete resolution, install, then build and typecheck | Open |

No product behavior has been implemented or tested yet. Unverified and missing features are tracked in the roadmap rather than represented as resolved issues.
