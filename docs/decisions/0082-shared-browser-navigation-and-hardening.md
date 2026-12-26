# 0082 Shared browser navigation and hardening

## Decision

The Web controller can send back, forward, refresh and address navigation through the existing authorized Neko input channel. Address entry accepts HTTP and HTTPS URLs without credentials. The adapter sends fixed shortcuts and paced, explicitly shifted US keyboard input. Navigation reports that input was sent, since the remote browser does not acknowledge the resulting URL. Viewers can mute or unmute their local media independently.

The worker starts Openbox with a root-owned configuration that removes desktop shortcuts and menus while retaining basic window focus. Chromium policy blocks file and internal browser pages, with exceptions for the new-tab page. [Chrome URL filter guidance](https://support.google.com/chrome/a/answer/9942583) describes the filter syntax. These measures supplement the existing worker sandbox, proxy and host firewall. They do not establish isolation on their own.

The supervisor accepts a strictly null-identity, revision-zero stopping tombstone for unknown-session cleanup. The API decodes the aggregate activity timestamp through the database column decoder before evaluating idle shutdown.

## Verification

Live worker startup, Openbox focus, Chromium policy enforcement, keyboard layout, navigation, audio autoplay, TURN media, extension behavior and cleanup require VPS and external-browser verification. Keep general access disabled until the recovery gates pass.
