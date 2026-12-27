#!/usr/bin/env bash
# Deploy the Veyra repository to the official host.
#
# Usage:
#   scripts/deploy.sh <local-repo-dir> [user@host] [port]
#
# The repository directory is uploaded as a tarball, extracted to
# ~/veyra-repo on the target host, and served by an nginx:alpine container on
# the given port (default 8081). The nginx configuration proxies /api/ to the
# submission server on the host (port 8083).
#
# The public hostname (veyra-repo.studio-nosa.live) is routed to this port by
# a Cloudflare Tunnel configured separately on the host.

set -euo pipefail

LOCAL_REPO="${1:?usage: deploy.sh <local-repo-dir> [user@host] [port]}"
TARGET="${2:-suiren@192.168.1.16}"
PORT="${3:-8081}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NGINX_CONF="${SCRIPT_DIR}/../admin/nginx.conf"

REMOTE_DIR="veyra-repo"
REMOTE_TAR="veyra-repo.tar.gz"

echo "Uploading ${LOCAL_REPO} to ${TARGET}..."
tar -czf - -C "${LOCAL_REPO}" . | ssh "${TARGET}" "cat > ~/${REMOTE_TAR}"

echo "Uploading nginx configuration..."
ssh "${TARGET}" "mkdir -p ~/veyra-nginx"
scp "${NGINX_CONF}" "${TARGET}:~/veyra-nginx/nginx.conf"

echo "Extracting on ${TARGET}..."
ssh "${TARGET}" "rm -rf ~/${REMOTE_DIR} && mkdir -p ~/${REMOTE_DIR} && tar -xzf ~/${REMOTE_TAR} -C ~/${REMOTE_DIR}"

echo "Restarting nginx container on port ${PORT}..."
ssh "${TARGET}" "docker rm -f veyra-repo 2>/dev/null || true"
ssh "${TARGET}" "docker run -d --name veyra-repo --restart unless-stopped -p ${PORT}:80 -v ~/${REMOTE_DIR}:/usr/share/nginx/html:ro -v ~/veyra-nginx/nginx.conf:/etc/nginx/conf.d/default.conf:ro nginx:alpine"

echo "Verifying..."
ssh "${TARGET}" "sleep 2; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:${PORT}/"

echo "Deployed to http://${TARGET#*@}:${PORT}/"
echo "Public URL: https://veyra-repo.studio-nosa.live/"
