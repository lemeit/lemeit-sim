#!/bin/bash
# Se ejecuta en Debian 12 con red deshabilitada, después de instalar el paquete.
set -euo pipefail
root=/usr/share/simprox
engine=/usr/lib/simprox/dwsim
test -x "$engine/dwsim-mcp"
test -z "$(ldd /usr/lib/simprox/simprox | grep 'not found' || true)"
test -z "$(ldd "$engine/dwsim-mcp" | grep 'not found' || true)"
test "$(ls /sys/class/net)" = lo

log=$(mktemp)
python3 -B "$root/server.py" --desktop --engine-root "$engine" --port 5920 >"$log" 2>&1 &
gateway=$!
cleanup() {
    kill "$gateway" 2>/dev/null || true
    wait "$gateway" 2>/dev/null || true
    cat "$log"
    rm -f "$log"
}
trap cleanup EXIT
python3 - "$root" <<'PY'
import json
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen

root = Path(sys.argv[1])
base = 'http://127.0.0.1:5920'
for attempt in range(55):
    try:
        with urlopen(base + '/api/catalog', timeout=2) as response:
            catalog = json.load(response)
        break
    except OSError:
        time.sleep(1)
else:
    raise SystemExit('El catálogo local no inició.')
assert catalog['engine'] == 'DWSIM 10.2.15'
assert catalog['compound_count'] > 0
with urlopen(base + '/', timeout=5) as response:
    version = subprocess.check_output(['dpkg-query', '-W', '-f=${Version}', 'simprox'], text=True)
    expected = f'SimProX Desktop · {version.replace("~", "-")}'
    assert expected in response.read().decode('utf-8')
case = (root / 'site/examples/mix.json').read_bytes()
request = Request(base + '/api/simulate', data=case, headers={'Content-Type': 'application/json'})
with urlopen(request, timeout=50) as response:
    result = json.load(response)
assert result['engine'] == 'DWSIM 10.2.15'
assert result['streams'] and result['balances']
assert all(abs(balance['mass_residual']) < 1e-7 for balance in result['balances'])
print('Debian 12 sin red externa: catálogo, editor y ejemplo de mezcla verificados.')
PY
