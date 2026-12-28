#!/bin/sh
# Install as /opt/watch/bin/cloud-bootstrap-worker in the operator's worker image.
set -eu
exec /usr/bin/node /opt/watch-shared-browser/supervisor-dist/apps/shared-browser-supervisor/src/cloud-bootstrap-worker.js
