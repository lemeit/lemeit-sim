#!/bin/sh
# Arranca el motor DWSIM MCP (solo en 127.0.0.1, con token aleatorio) y el gateway SimProX.
# Variables: SIM_ORIGIN_KEY (secreto compartido con el Worker), SIM_PUBLIC_HOST (nombres de host,
# separados por comas), PORT (lo fija Cloud Run). Opcionales: SIM_PUBLIC_ORIGIN, SIM_MAX_PER_MINUTE, SIM_MAX_PER_HOUR.
set -eu
: "${SIM_ORIGIN_KEY:?Falta SIM_ORIGIN_KEY}" "${SIM_PUBLIC_HOST:?Falta SIM_PUBLIC_HOST}"
APP_DIR=${APP_DIR:-/app}
ENGINE_BIN=${ENGINE_BIN:-/opt/dwsim-mcp/dwsim-mcp}
RUN_DIR=${RUN_DIR:-$(mktemp -d)}
umask 077
printf '%s' "$SIM_ORIGIN_KEY" > "$RUN_DIR/origin-key"
od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$RUN_DIR/mcp-token"
"$ENGINE_BIN" --http --host 127.0.0.1 --port 5901 --token "$(cat "$RUN_DIR/mcp-token")" >&2 &
engine=$!
trap 'kill "$engine" 2>/dev/null || true' EXIT INT TERM
i=0
until python3 - <<'PY' 2>/dev/null
import urllib.request,urllib.error
try: urllib.request.urlopen('http://127.0.0.1:5901/health',timeout=1)
except urllib.error.HTTPError: pass
PY
do
  i=$((i+1)); [ "$i" -le 120 ] || { echo 'El motor DWSIM no arrancó.' >&2; exit 1; }
  kill -0 "$engine" 2>/dev/null || { echo 'El motor DWSIM terminó al arrancar.' >&2; exit 1; }
  sleep 0.5
done
exec python3 "$APP_DIR/server.py" --mcp-token-file "$RUN_DIR/mcp-token" \
  --bind 0.0.0.0 --port "${PORT:-8080}" \
  --public-origin "${SIM_PUBLIC_ORIGIN:-https://sim.lemeit.ar}" \
  --origin-key-file "$RUN_DIR/origin-key" --public-host "$SIM_PUBLIC_HOST" \
  --max-per-minute "${SIM_MAX_PER_MINUTE:-30}" --max-per-hour "${SIM_MAX_PER_HOUR:-600}"
