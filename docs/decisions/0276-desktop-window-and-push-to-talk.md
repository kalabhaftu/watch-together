# 0276 Desktop window state and push-to-talk

## Decision

Persist the main window's normal bounds and maximized state in the desktop app configuration directory. Restore bounds against available monitor work areas and keep the window visible when saved state is invalid. Debounce writes and flush on close.

Offer a device-local launch preference for showing the window or starting in the system tray. Default to showing the window. This setting does not register Watch with the operating system's startup manager.

On Windows, offer an opt-in global Ctrl+Shift+Space push-to-talk shortcut while room voice is connected. Register only the chord, fence events by session identifier, and release the registration on disconnect, disable, or exit. Prepare a muted microphone track before registration. Close the media gate on release and disconnect if mute cannot be confirmed.

## Consequences

The shortcut may be unavailable if another application has registered it. Microphone permission is requested when preparing push-to-talk. Other operating systems do not offer the global shortcut. Window restoration, tray launch and microphone behavior need verification in an installed Windows build.

Offline locked Cargo checking and the desktop TypeScript/Vite production build passed. No native runtime checks were performed.
