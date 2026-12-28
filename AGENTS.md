# Repository instructions

Read `docs/PROGRESS.md`, `docs/NEXT_STEPS.md`, `docs/REMAINING.md`, `docs/ISSUES.md`, `docs/BLOCKERS.md`, and relevant decisions before development. The supplied `MASTER DEVELOPMENT PROMPT.md` describes the product requirements. `docs/PROGRESS.md` is the canonical status; keep other trackers consistent.

Work web-first through the roadmap. Web is Next.js; the independent desktop client is Tauri 2/React/Vite; Android is native Kotlin with Jetpack Compose and Material 3; the backend is NestJS/Fastify. Share contracts and design tokens rather than depending on Next.js server code in desktop. Add dependencies only when needed and pin versions and lockfiles. Do not add empty implementation placeholders. Do not represent untested features as working.

Enforce permissions server-side, protect secrets, keep browser session credentials out of localStorage, and never bypass DRM or platform permissions. Do not deploy, push, purchase services, rewrite history, or remove unrelated files without authorization.

Run checks relevant to changes, update the progress and feature matrix, document decisions and limitations, and commit verified milestones with conventional commit messages. Keep documentation and commands aligned with what exists. Use PowerShell-compatible instructions for Windows.

## Code organization and maintainability

- Give each source file one clear primary responsibility. Split product features into focused API controllers/services, web components/clients, and desktop Rust modules instead of extending a catch-all file.
- Apply the same responsibility boundaries across Next.js, Tauri/React, Kotlin/Compose, Rust, and backend code, including UI files: pages and screens compose focused feature components, state hooks, transport, and presentation; separate distinct workflows even when the file is short.
- Keep framework entry points and screen/page components as thin composers. Put feature state, validation, transport calls, and substantial UI sections in feature-scoped modules with names that show their purpose.
- For Tauri, keep Rust HTTP commands and response validators grouped by domain (account, rooms, playback, social, watchlists) in separate modules. Keep `lib.rs` focused on shared transport/state and command registration.
- For Next.js, keep route handlers focused on HTTP/proxy boundaries and put large feature interfaces in separate client components. Keep request/response parsers near the feature contract; share validators when multiple routes need the same rule.
- For NestJS, keep controllers focused on input/auth/HTTP handling and put database behavior in a domain service. Keep unrelated feature queries out of broad services.
- Apply single responsibility regardless of file size: when one file mixes unrelated product domains or layers (for example UI rendering, transport, authorization policy, and persistence), extract those responsibilities even if the file is short. A screen may compose feature modules, but should not own several unrelated workflows.
- Treat roughly 500 lines as a review prompt, not a hard limit or target. Before expanding a larger file, split distinct responsibilities; do not create tiny files solely to meet a line count. A cohesive module may remain large, while a short file still needs splitting when it owns distinct workflows. Apply these boundaries consistently to web pages/components/styles, API modules, Tauri UI/Rust, and Kotlin/Compose screens/modules. Avoid files that combine three or more unrelated product tasks.
- Reuse shared contracts and validation where it clarifies ownership. Do not duplicate security checks or create generic abstractions that obscure domain rules.
- For features used by multiple TypeScript clients, keep the wire contract and response validation in a framework-neutral module under `packages/contracts`; platform files should adapt transport and presentation without copying the contract. Keep cross-language API behavior documented in the API contract when native types cannot consume that module directly.
- For realtime media integrations, keep membership authorization and short-lived credential issuance in the API, response validation in a shared contract, and SDK connection/device/track lifecycle in feature-scoped platform adapters. Screens and route handlers should only compose those modules; never place provider secrets in a client or claim encryption/permissions that are not implemented and verified.
- When refactoring, preserve public behavior and keep the change focused. Apply modularization incrementally alongside feature work instead of pausing the roadmap for a broad split-only rewrite. Note remaining distinct candidates in project tracking.

## Delegated work and verification

- Give each subagent a clear file/domain boundary and the agreed API contract. Avoid assigning concurrent edits to the same files; coordinate before changing shared contracts.
- Subagents do not commit. The primary agent reviews and integrates their changes, updates canonical documentation, runs relevant lightweight checks, and commits the milestone.
- Do not add or run tests unless the user asks. Use relevant typechecks, migration consistency, formatting, and production builds when they are available without unnecessary downloads; document runtime and build limits accurately.
- Do not add dependencies or initialize platform packages unless needed for the feature and within the user's stated download limit.
- Resume from the canonical progress record and the current diff. Do not repeat completed reviews or checks on unchanged code merely because a milestone ended or context compacted.
- Record the scope and outcome of each verification once. Recheck only when relevant inputs changed, a prior result was inconclusive, or a new integration boundary needs verification. Continue the roadmap after committing a milestone.
