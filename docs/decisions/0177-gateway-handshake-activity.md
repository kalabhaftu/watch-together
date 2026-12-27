# Gateway handshake activity

The gateway tracks pending validated WebSocket handshakes per session. When a handshake finishes or fails, activity is reconciled against all pending handshakes and registered connections. A failed connection no longer marks a session inactive while another participant remains connected.

Incoming sockets have an error handler before authentication and lease requests begin. The upstream rejection response also handles stream errors. These changes preserve the existing permission checks and periodic activity reporting.

Gateway source checks cover compilation. Concurrent connections, disconnects and idle shutdown still require staging verification.
