#!/bin/sh
set -eu

main() {
  cd "$(dirname "$0")"
  git pull --ff-only
  docker compose build --pull
  docker compose up -d
  docker image prune -f --filter label=com.docker.compose.project=pronolol
  docker builder prune -f --max-used-space 10gb
}

main
exit
