# Web playback synchronization recovery

Paused video uses a tighter seek threshold because rate correction cannot move a paused player. Seekable ranges and in-flight seeks are respected. Play attempts are scoped to the current source and blocked autoplay retains its retry message.

Web typecheck and production build passed. Browser behavior remains unverified.
