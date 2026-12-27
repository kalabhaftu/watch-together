# Web shared-browser start replay

The Web client retains a start request ID in memory for the same room and screen choice after a timeout, rate limit or server failure. Retrying can recover the existing reservation through the API's request-ID handling. A successful status refresh with an active session clears the pending ID.

A replay of a failed or ended start clears the attempt and lets the owner start again. Definitive client errors clear the pending ID. Changing the screen choice creates a new request ID. The ID is not persisted across page reloads.

Live lost-response recovery and concurrent starts remain unverified.
