# Shared-browser credential renewal

The Web client requests a fresh gateway grant when its observed control role changes. This reconnects Neko with the current profile after the gateway closes connections using the previous permission. Grants that expire before the browser session are renewed shortly before expiry. A failed renewal clears the connection and offers the existing join flow again.

The API remains responsible for membership and controller authorization. A grant is replaced on issuance for the same account and session, so another tab using that account can lose its connection. Grants capped by the session expiry are not renewed.

Web typechecking passed. Live role changes, renewal timing, multiple tabs and media recovery still require staging verification.
