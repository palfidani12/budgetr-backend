#!/bin/bash
# Double-click in Finder (or run ./budgetr.command) to start budgetr and open it.
cd "$(dirname "$0")" || exit 1

if ! docker info >/dev/null 2>&1; then
  echo "Starting Docker..."
  open -a Docker
  until docker info >/dev/null 2>&1; do sleep 2; done
fi

# The old standalone database container shares the data volume; it must not run too
docker stop budgetr-postgres >/dev/null 2>&1

# The database starts first, so the daily backup is taken before any update changes it
docker compose up -d --wait db || { echo "Could not start the database. Press Enter to close."; read -r; exit 1; }
scripts/backup.sh

echo "Starting budgetr (the first start builds the app and takes a few minutes)..."
docker compose up -d --build || { echo "Could not start. Press Enter to close."; read -r; exit 1; }

echo "Waiting for the API..."
for _ in $(seq 1 90); do
  # 401 means the API is up and asking for a login
  if [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8800/api/user/me)" = "401" ]; then
    open http://localhost:8800
    echo "budgetr is running at http://localhost:8800"
    exit 0
  fi
  sleep 1
done
echo "The API didn't come up. See: docker compose logs api"
read -r -p "Press Enter to close."
