#!/usr/bin/env python3
"""Check local gateway rejection paths without issuing credentials or opening a session."""

import argparse
import base64
import http.client
import secrets
import sys
import uuid
from urllib.parse import urlsplit


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True, help="Configured public HTTPS origin")
    parser.add_argument("--port", type=int, default=3102, help="Loopback gateway port")
    args = parser.parse_args()
    try:
        origin = urlsplit(args.origin)
        valid = (origin.scheme == "https" and origin.hostname and not origin.username
                 and not origin.password and not origin.path and not origin.query
                 and not origin.fragment and origin.port != 0 and 1 <= args.port <= 65535)
    except ValueError:
        valid = False
    if not valid:
        parser.error("Use an HTTPS origin without a path, credentials, query or fragment and a valid port")

    room, session = uuid.uuid4(), uuid.uuid4()
    route = f"/shared-browser/rooms/{room}/sessions/{session}/api"
    host = origin.netloc
    token = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
    upgrade = {"Host": host, "Origin": args.origin, "Connection": "Upgrade",
               "Upgrade": "websocket", "Sec-WebSocket-Version": "13",
               "Sec-WebSocket-Key": base64.b64encode(secrets.token_bytes(16)).decode()}
    cases = [
        ("gateway liveness", "/health/live", {"Host": host}, {204}),
        ("whoami without grant", route + "/whoami", {"Host": host}, {404}),
        ("websocket wrong origin", route + "/ws", {**upgrade, "Origin": "https://invalid.example"}, {403}),
        ("websocket without grant", route + "/ws", upgrade, {403}),
        # A random, well-formed grant must never upgrade. A disabled API or an
        # unavailable introspection service can both produce 503.
        ("websocket unknown grant", route + "/ws", {**upgrade, "Cookie": "watch_shared_browser=" + token}, {404, 503}),
    ]
    failed = False
    for label, path, headers, expected in cases:
        connection = http.client.HTTPConnection("127.0.0.1", args.port, timeout=10)
        try:
            connection.request("GET", path, headers=headers)
            status = connection.getresponse().status
            print(f"{label}: HTTP {status}")
            failed |= status not in expected
        except (OSError, http.client.HTTPException):
            print(f"{label}: connection failed", file=sys.stderr)
            failed = True
        finally:
            connection.close()
    print("This checks rejection paths only; it does not verify an authorized session or media.")
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
