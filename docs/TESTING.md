# Testing

Testing is a release requirement. Record commands, environment and results; a compile check alone does not prove a feature works.

## Verified now

| Scope | Command or exercise | Result | Limit |
| --- | --- | --- | --- |
| Repository foundation | `pnpm run check` | Passed | Checks required files and generated token drift only |
| API | `pnpm --filter @watch/api test` | Passed: TypeScript build and 10 Vitest cases | Covers liveness response, missing readiness route, and port parsing only |
| API HTTP process | Start API, request `http://127.0.0.1:3001/health/live` | Returned `{"status":"ok"}` | Single local process; no dependency readiness, auth or multi-user flow |
| Windows prerequisite script | Run normally and with an empty `PATH` | Reported tools and nonzero status for missing required tools | Presence does not verify SDKs or service readiness |

## Not yet verified

Web build, typecheck, browser states, accessibility, API-to-web connection, migrations, database integration, auth security, room permissions, cross-client workflows, desktop builds, Android builds, media and poor-network behavior remain untested. Docker and Flutter are unavailable in the observed environment. Add meaningful tests with each implementation and record exact results here; never mark a feature tested just because its workspace compiles.
