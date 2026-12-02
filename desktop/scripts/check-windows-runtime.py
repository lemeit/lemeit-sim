"""Arranca el gateway con el runtime que se distribuiría en Windows."""
import json
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener


root = Path(sys.argv[1]).resolve()
with socket.socket() as probe:
    probe.bind(('127.0.0.1', 0))
    port = probe.getsockname()[1]

base = f'http://127.0.0.1:{port}'
http = build_opener(ProxyHandler({}))
with subprocess.Popen([
    sys.executable, '-B', str(root / 'server.py'), '--desktop',
    '--engine-root', str(root / 'dwsim'), '--port', str(port),
], cwd=root) as gateway:
    try:
        for _ in range(60):
            if gateway.poll() is not None:
                raise RuntimeError(f'El servicio local terminó con código {gateway.returncode}.')
            try:
                with http.open(base + '/api/catalog', timeout=2) as response:
                    catalog = json.load(response)
                break
            except OSError:
                time.sleep(1)
        else:
            raise RuntimeError('El catálogo local no inició.')

        assert catalog['engine'] == 'DWSIM 10.2.15' and catalog['compound_count'] > 0
        with http.open(base + '/', timeout=5) as response:
            assert b'SimProX' in response.read()
        case = (root / 'site/examples/mix.json').read_bytes()
        request = Request(base + '/api/simulate', data=case, headers={'Content-Type': 'application/json'})
        with http.open(request, timeout=50) as response:
            result = json.load(response)
        assert result['engine'] == 'DWSIM 10.2.15'
        assert result['streams'] and result['balances']
        assert all(abs(balance['mass_residual']) < 1e-7 for balance in result['balances'])
        print('Windows x64: catálogo, editor local y balance de mezcla verificados.')
    finally:
        if gateway.poll() is None:
            gateway.terminate()
