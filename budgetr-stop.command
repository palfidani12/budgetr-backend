#!/bin/bash
# Double-click to stop budgetr. Your data stays in the Docker volume.
cd "$(dirname "$0")" || exit 1
docker compose stop
echo "budgetr is stopped."
