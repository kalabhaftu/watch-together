#!/usr/bin/env python3
"""Exercise the private supervisor with a disposable worker. Run on the staging host."""

import argparse
import ipaddress
import json
import os
import signal
import socket
import ssl
import subprocess
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, ProxyHandler, Request, build_opener


class SmokeError(Exception):
    """A safe-to-display failure without credentials or response bodies."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def read_settings(path):
    wanted = {
        "SHARED_BROWSER_SUPERVISOR_URL",
        "SHARED_BROWSER_SUPERVISOR_CA_FILE",
        "SHARED_BROWSER_SUPERVISOR_CLIENT_CERT_FILE",
        "SHARED_BROWSER_SUPERVISOR_CLIENT_KEY_FILE",
    }
    settings = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        key, sep, value = line.partition("=")
        if sep and key.strip() in wanted:
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            if key.strip() in settings:
                raise SmokeError("Duplicate supervisor setting.")
            settings[key.strip()] = value
    if set(settings) != wanted or not all(settings.values()):
        raise SmokeError("Supervisor settings are incomplete.")
    return settings


def private_client(settings):
    base = settings["SHARED_BROWSER_SUPERVISOR_URL"].rstrip("/")
    url = urlsplit(base)
    if (url.scheme != "https" or url.hostname not in ("supervisor.internal", "localhost", "127.0.0.1", "::1")
            or url.username or url.password or url.path or url.query or url.fragment):
        raise SmokeError("Supervisor URL must be a private HTTPS origin.")
    addresses = socket.getaddrinfo(url.hostname, url.port or 443, type=socket.SOCK_STREAM)
    if not addresses or any(not ipaddress.ip_address(item[4][0]).is_loopback for item in addresses):
        raise SmokeError("Supervisor origin must resolve only to loopback.")
    paths = [settings["SHARED_BROWSER_SUPERVISOR_" + name] for name in
             ("CA_FILE", "CLIENT_CERT_FILE", "CLIENT_KEY_FILE")]
    if any(not Path(path).is_absolute() or not Path(path).is_file() for path in paths):
        raise SmokeError("Supervisor TLS files are unavailable.")
    context = ssl.create_default_context(cafile=paths[0])
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(paths[1], paths[2])
    opener = build_opener(ProxyHandler({}), HTTPSHandler(context=context), NoRedirect())

    def request(method, route, payload=None):
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if data is not None else {}
        req = Request(base + route, data=data, headers=headers, method=method)
        try:
            with opener.open(req, timeout=55) as response:
                if response.status != 200:
                    raise SmokeError("Supervisor returned an unexpected status.")
                body = response.read(65537)
                if len(body) > 65536:
                    raise SmokeError("Supervisor response exceeded the size limit.")
                return json.loads(body)
        except HTTPError as error:
            raise SmokeError(f"Supervisor returned HTTP {error.code}.") from None
        except (URLError, TimeoutError, OSError, ValueError):
            raise SmokeError("Supervisor request failed or returned invalid JSON.") from None

    return request


def docker_resources(session_id, user, docker_socket):
    command = ["runuser", "-u", user, "--", "env", "-u", "DOCKER_CONTEXT",
               "DOCKER_HOST=unix://" + docker_socket, "docker"]
    label = "label=com.watch.shared-browser.session-id=" + session_id
    for kind, options in (
        ("containers", ["ps", "-a", "--format", "{{.ID}}"]),
        ("networks", ["network", "ls", "--format", "{{.ID}}"]),
        ("volumes", ["volume", "ls", "--format", "{{.Name}}"]),
    ):
        try:
            result = subprocess.run(command + options + ["--filter", label], capture_output=True,
                                    text=True, timeout=15, check=True)
        except (OSError, subprocess.SubprocessError):
            raise SmokeError("Cannot inspect rootless Docker resources.") from None
        if result.stdout.strip():
            return kind
    return None


def probe_worker_egress(session_id, user, docker_socket):
    command = ["runuser", "-u", user, "--", "env", "-u", "DOCKER_CONTEXT",
               "DOCKER_HOST=unix://" + docker_socket, "docker"]
    label = "label=com.watch.shared-browser.session-id=" + session_id
    try:
        workers = subprocess.run(command + ["ps", "--filter", label, "--format", "{{.ID}}"],
                                 capture_output=True, text=True, timeout=15, check=True).stdout.splitlines()
        if len(workers) != 1 or not all(c in "0123456789abcdef" for c in workers[0]):
            raise SmokeError("Cannot identify the disposable worker.")
        worker = workers[0]
        available = subprocess.run(command + ["exec", worker, "sh", "-c", "command -v curl >/dev/null"],
                                   capture_output=True, timeout=15)
        if available.returncode != 0:
            raise SmokeError("Worker does not provide curl for the optional egress probe.")
        result = subprocess.run(command + ["exec", worker, "curl", "--silent", "--show-error",
                                "--noproxy", "", "--proxy", "http://egress.shared-browser.internal:3128",
                                "--connect-timeout", "8", "--max-time", "15", "--output", "/dev/null",
                                "--write-out", "%{http_code}", "https://example.org/"],
                               capture_output=True, text=True, timeout=25)
        if result.returncode != 0 or result.stdout.strip() != "200":
            raise SmokeError("Worker HTTPS egress probe did not return HTTP 200.")
    except (OSError, subprocess.SubprocessError):
        raise SmokeError("Cannot run the worker egress probe.") from None
    print("Disposable worker reached the public HTTPS probe through egress.", flush=True)


def read_sessions(path):
    state = json.loads(Path(path).read_text(encoding="utf-8"))
    if (not isinstance(state, dict) or state.get("version") != 1
            or not isinstance(state.get("sessions"), list)
            or any(not isinstance(row, dict) for row in state["sessions"])):
        raise SmokeError("Supervisor state format is invalid.")
    return state["sessions"]


def session_status(path, session_id):
    matches = [row for row in read_sessions(path) if row.get("sessionId") == session_id]
    if len(matches) > 1:
        raise SmokeError("Supervisor state contains duplicate session IDs.")
    return matches[0].get("status") if matches else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", default="/opt/watch/.env")
    parser.add_argument("--state-file", default="/opt/watch-shared-browser/state/sessions.json")
    parser.add_argument("--docker-user", default="watch-sb")
    parser.add_argument("--docker-socket", default="/run/user/997/docker.sock")
    parser.add_argument("--probe-egress", action="store_true",
                        help="Check HTTPS through the proxy from the disposable worker using its installed curl.")
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise SmokeError("Run as root on the staging host.")

    request = private_client(read_settings(args.env_file))
    if any(row.get("status") in ("starting", "running", "stopping") for row in read_sessions(args.state_file)):
        raise SmokeError("Active or stopping sessions exist; defer the smoke run.")
    session_id, room_id = str(uuid.uuid4()), str(uuid.uuid4())
    if session_status(args.state_file, session_id) is not None:
        raise SmokeError("Generated session already exists.")
    if docker_resources(session_id, args.docker_user, args.docker_socket):
        raise SmokeError("Generated session already has Docker resources.")
    expiry = (datetime.now(timezone.utc) + timedelta(minutes=3)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    print(f"Private smoke session {session_id}", flush=True)
    failed = False
    try:
        response = request("POST", "/v1/sessions", {
            "sessionId": session_id, "roomId": room_id, "expiresAt": expiry,
        })
        if response != {"ready": True} or session_status(args.state_file, session_id) != "running":
            raise SmokeError("Worker did not reach the running state.")
        print("Private worker started.", flush=True)
        if args.probe_egress:
            probe_worker_egress(session_id, args.docker_user, args.docker_socket)
    except SmokeError as error:
        print(error, file=sys.stderr)
        failed = True
    finally:
        # The start response can be lost after the supervisor accepts it.
        # Stop the unique session even when the start request failed.
        try:
            response = request("DELETE", "/v1/sessions/" + session_id)
            if response != {"stopped": True}:
                raise SmokeError("Supervisor did not confirm stop.")
        except SmokeError as error:
            print(error, file=sys.stderr)
            failed = True
        try:
            if session_status(args.state_file, session_id) != "stopped":
                raise SmokeError("Session is not stopped; inspect the supervisor state.")
            remaining = docker_resources(session_id, args.docker_user, args.docker_socket)
            if remaining:
                raise SmokeError(f"Session still has Docker {remaining}; inspect before cleanup.")
            print("Stopped state confirmed; no session-labeled Docker resources remain.", flush=True)
        except (SmokeError, OSError, ValueError) as error:
            detail = str(error) if isinstance(error, SmokeError) else type(error).__name__
            print(f"Cleanup verification failed for session {session_id}: {detail}", file=sys.stderr)
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    def terminate(_signum, _frame):
        raise KeyboardInterrupt()

    signal.signal(signal.SIGTERM, terminate)
    try:
        sys.exit(main())
    except (SmokeError, OSError, ValueError, KeyError, KeyboardInterrupt) as error:
        print(f"Private smoke failed ({type(error).__name__}).", file=sys.stderr)
        sys.exit(1)
