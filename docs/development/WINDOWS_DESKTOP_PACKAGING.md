# Windows desktop packaging

The **Package Windows desktop installers** GitHub Actions workflow builds the independent Tauri app on a Windows runner. It runs only when manually dispatched and uploads NSIS and MSI installers as workflow artifacts. Installers are unsigned by default. The optional signing input uses the configuration in [Windows signing](WINDOWS_SIGNING.md). The workflow does not publish or deploy.

## Run the workflow

1. Open the repository’s **Actions** tab and select **Package Windows desktop installers**.
2. Select **Run workflow**, choose the branch containing the desired source, and start the run.
3. After the run succeeds, download `watch-windows-nsis` or `watch-windows-msi` from its artifacts. GitHub downloads each artifact as a ZIP archive.

Artifacts are configured for 14-day retention, subject to repository policy. Access follows the repository’s Actions permissions. The workflow uses the desktop lockfile with `--frozen-lockfile` and passes `--locked` to Cargo. It follows the existing Windows build workflow’s Node, pnpm and stable Rust setup.

## Installation and limits

Extract the ZIP and run the installer on a compatible Windows machine. WebView2 is required. Windows may display an unknown-publisher or SmartScreen warning for unsigned installers or publishers without established reputation. Verify the workflow source and artifact provenance before running an installer. A trusted signing certificate and a separately authorized release process are needed for public distribution.

The existing desktop build workflow continues to compile with `--no-bundle` on changes. This manual workflow does not verify installation, upgrades, uninstall behavior, WebView media playback, or live API access. Check those separately on Windows before distributing a build.
