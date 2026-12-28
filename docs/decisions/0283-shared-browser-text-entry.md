# 0283 Shared-browser text entry

## Decision

Provide a Web control for typing into a focused remote field using the existing controller input channel. Limit input to 128 printable ASCII characters, avoid clipboard access and do not submit the remote form automatically. Cancel releases held keys and stops the sequence. Control ownership and session lifetime remain enforced by the existing browser channel.

Set Chromium's managed WebRTC IP handling policy to disable non-proxied UDP. The display streaming service remains separate from Chromium. Existing workers must be recreated to pick up the changed policy.

## Consequences

Unicode input and file transfer are unavailable through this control. The policy is defense in depth and does not establish network isolation on its own. Text entry and the updated worker policy remain unverified at runtime.
