# CI and build workflows

GitHub Actions runs the existing foundation checks and the platform build workflows. Web/API builds include TypeScript checks and Drizzle consistency. Windows builds run Rust Clippy and build the Tauri executable without a signed installer. Android runs debug lint and assembles a debug APK. Container builds produce local CI images for the media and shared-browser components.

Build workflows use path filters and can also be started manually. The security workflow checks the two pnpm lockfiles for high-severity advisories and scans Git history with a pinned Gitleaks container. Review findings before adding exceptions. The full-history scan can expose older committed findings.

Workflows have read-only repository permissions and do not publish images, binaries or releases. Signed releases require separate credentials and authorization. Rust formatting coverage and signed release workflows remain to be added. Workflow execution on GitHub has not been verified locally.
