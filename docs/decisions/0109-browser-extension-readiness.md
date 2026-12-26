# Browser extension readiness

The supervisor checks the pinned Chromium profile for nonempty manifests for both required extensions before accepting a worker. It repeats the check during reconciliation. The profile is ephemeral and installation can be asynchronous.

Manifest presence does not prove that the extensions are enabled or filtering. Docker exec compatibility and effective filtering require staging verification.
