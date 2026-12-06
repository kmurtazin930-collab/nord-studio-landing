#!/bin/sh
set -eu

# Healthcheck and one-off node commands should not restart the server.
if [ "${1:-}" = "node" ] && [ "${2:-}" != "src/index.js" ]; then
  exec "$@"
fi

data_dir=$(dirname "${SUBMISSIONS_PATH:-/data/submissions.jsonl}")
mkdir -p "$data_dir"
chown -R node:node "$data_dir"
exec su-exec node "$@"
