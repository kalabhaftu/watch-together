# Remote queue URL lists

## Decision

Web can load a user-selected HTTPS text list directly from the user's browser. The request omits credentials and referrers, rejects redirects, and has a 15-second timeout and a 41,000-byte limit. The helper accepts up to 20 nonempty UTF-8 lines. The remote server must allow cross-origin requests.

Loading replaces the local preview. The existing queue validation and owner-authorized import action still apply, and nothing is added until the user confirms the import. The browser rejects IP literals and known local names, but cannot verify DNS resolution. This helper is not a server-side network security boundary. The destination receives the device's request.

Android also supports user-selected HTTPS text lists. It uses a separate HTTP client without Watch credentials, rejects redirects, and bounds response size and time. DNS results must be public when resolved by the client. Desktop does not yet expose URL-list loading. Interactive behavior remains unverified.
