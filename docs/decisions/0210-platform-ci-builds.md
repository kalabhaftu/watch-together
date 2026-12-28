# Platform CI builds

Add path-filtered Web/API, Windows Tauri, Android and container build workflows. Add dependency advisory and Git history secret scanning. Jobs use read-only repository permissions and never publish artifacts externally.

The workflows are configured in source and have not run on GitHub. Windows packaging with signing and release publishing require separately configured credentials. Repository-wide Rust formatting has existing differences and is not yet enforced. See [CI](../CI.md).
