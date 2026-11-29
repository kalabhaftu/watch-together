# Repository instructions

Read `docs/PROGRESS.md`, `docs/NEXT_STEPS.md`, `docs/REMAINING.md`, `docs/ISSUES.md`, `docs/BLOCKERS.md`, and relevant decisions before development. The supplied `MASTER DEVELOPMENT PROMPT.md` describes the product requirements. `docs/PROGRESS.md` is the canonical status; keep other trackers consistent.

Work web-first through the roadmap. Web is Next.js; the independent desktop client is Tauri 2/React/Vite; Android is Flutter; the backend is NestJS/Fastify. Share contracts and design tokens rather than depending on Next.js server code in desktop. Add dependencies only when needed and pin versions and lockfiles. Do not add empty implementation placeholders. Do not represent untested features as working.

Enforce permissions server-side, protect secrets, keep browser session credentials out of localStorage, and never bypass DRM or platform permissions. Do not deploy, push, purchase services, rewrite history, or remove unrelated files without authorization.

Run checks relevant to changes, update the progress and feature matrix, document decisions and limitations, and commit verified milestones with conventional commit messages. Keep documentation and commands aligned with what exists. Use PowerShell-compatible instructions for Windows.
