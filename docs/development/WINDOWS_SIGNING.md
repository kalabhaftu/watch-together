# Optional Windows installer signing

The manually dispatched **Package Windows desktop installers** workflow produces unsigned installers by default. Selecting **sign** enables Authenticode signing of both NSIS and MSI artifacts. It does not publish a release or deploy anything.

## Configuration

Configure these repository Actions secrets before selecting signing.

- `WINDOWS_SIGNING_CERTIFICATE_BASE64` contains the base64-encoded PFX with its code-signing private key.
- `WINDOWS_SIGNING_CERTIFICATE_PASSWORD` contains the PFX password.

Configure the repository Actions variable `WINDOWS_SIGNING_TIMESTAMP_URL` with the HTTP or HTTPS RFC 3161 timestamp service URL. The URL must not contain credentials, query parameters, or a fragment. Use the endpoint required by the certificate issuer or your signing policy.

Base64 is an encoding, not encryption. Keep the PFX, password, and encoded value out of source control and logs. Restrict repository and workflow permissions to trusted operators. The certificate must be valid for code signing and trusted by the Windows runner. Hardware-backed or remote signing keys are not supported by this PFX workflow.

## Output and cleanup

The signed path imports the certificate into the current runner user's certificate store, signs and timestamps each installer with the installed Windows SDK SignTool, then checks the signer and Windows trust status. It writes a SHA-256 sidecar for each installer and verifies the signatures and checksums again before uploading the artifacts. Temporary PFX files and newly imported certificate entries and private keys are removed in cleanup, including after a signing failure. The workflow fails if signing or verification fails.

The artifacts remain private to the workflow's access policy and retention period. Verify the signer and checksums again before distributing an installer. A checksum from the same artifact detects corruption and does not independently authenticate its publisher. The workflow has not been run against a real signing certificate; installed-app behavior and SmartScreen reputation require separate verification.
