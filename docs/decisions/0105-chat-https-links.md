# 0105 Clickable chat links

## Decision

Room and direct messages on Web and desktop recognize explicit HTTPS links. Links open only when selected. Web opens a separate tab without a referrer. Desktop asks the native shell to open the validated HTTPS URL in the default browser.

The renderer preserves message text and leaves malformed or credential-bearing links as text. It does not fetch remote previews, images or metadata.

## Limits

The client and native source share URL validation rules appropriate to their boundaries. Browser navigation and native external opening remain unverified in interactive runtimes.
