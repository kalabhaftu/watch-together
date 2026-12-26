# Browser extension readiness

The supervisor checks the pinned Chromium profile for nonempty manifests for both required extensions before accepting a worker. It repeats the check during reconciliation. The profile is ephemeral and installation can be asynchronous.

A private VPS worker showed both manifests when inspected as UID 1000. The guard was subsequently staged and the private worker smoke passed with clean resource removal. Manifest presence does not prove that the extensions are enabled or filtering. Docker exec compatibility passed in the private worker smoke. Effective filtering still requires verification.
