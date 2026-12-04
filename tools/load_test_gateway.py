"""Prueba de carga del gateway con un motor DWSIM simulado.

No necesita DWSIM: reemplaza `simulate` por una espera de CALC_S segundos y
levanta el gateway real (BoundedServer + Handler) en un puerto local. Mide qué
recibe cada alumno de una clase que pulsa «Calcular» casi al mismo tiempo.

    python tools/load_test_gateway.py --alumnos 28 --calc-s 3 --rondas 3

El tiempo de cálculo es un supuesto: medilo en tu motor (Windows lanza un
DWSIM aislado por cálculo) y pasalo con --calc-s para que el resultado sea
representativo.
"""
import argparse
import http.client
import json
import statistics
import sys
import threading
import time
from collections import Counter
from functools import partial
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server  # noqa: E402

BODY = json.dumps({'nodes': [], 'edges': []}).encode()
ORIGIN = 'https://sim.lemeit.ar'
KEY = 'clave-de-prueba'


def start_gateway(calc_s):
    """Gateway real con motor simulado; devuelve (servidor, puerto)."""
    server.validate_graph = lambda graph, catalog: None
    server.simulate = lambda engine, graph: (time.sleep(calc_s), {'ok': True})[1]
    gw = server.BoundedServer(('127.0.0.1', 0), partial(server.Handler, directory=str(ROOT / 'site')))
    gw.desktop_mode = False
    gw.shared_mcp = True
    gw.engine = SimpleNamespace(catalog={'compounds': []}, get_catalog=lambda: {'compounds': []})
    gw.public_origin = ORIGIN
    gw.origin_key = KEY
    threading.Thread(target=gw.serve_forever, daemon=True).start()
    return gw, gw.server_port


def one_request(port, results, t0, delay):
    time.sleep(delay)
    started = time.monotonic()
    try:
        conn = http.client.HTTPConnection('127.0.0.1', port, timeout=90)
        conn.putrequest('POST', '/api/simulate', skip_host=True)
        for name, value in (('Host', 'sim-engine.internal'), ('X-Origin-Key', KEY), ('Origin', ORIGIN),
                            ('Content-Type', 'application/json'), ('Content-Length', str(len(BODY)))):
            conn.putheader(name, value)
        conn.endheaders(BODY)
        response = conn.getresponse()
        status = response.status
        if status != 200:
            error = json.loads(response.read() or b'{}').get('error', '')
            reason = ('cola llena' if 'en espera' in error else 'espera excedida' if 'esperó demasiado' in error
                      else 'tope global de cálculos' if 'límite de cálculos' in error else 'motor ocupado' if 'ocupado' in error else error[:30])
            status = f'{status} · {reason}'
        conn.close()
    except Exception as exc:  # corte de conexión, timeout, etc.
        status = 'sin respuesta (' + type(exc).__name__ + ')'
    results.append((status, time.monotonic() - started, started - t0))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--alumnos', type=int, default=28)
    ap.add_argument('--calc-s', type=float, default=3.0, help='duración supuesta de un cálculo')
    ap.add_argument('--rondas', type=int, default=3, help='veces que cada alumno pulsa Calcular')
    ap.add_argument('--pausa-s', type=float, default=45.0, help='pausa entre rondas')
    ap.add_argument('--dispersion-s', type=float, default=3.0, help='ventana en que arrancan los alumnos de una ronda')
    args = ap.parse_args()

    gw, port = start_gateway(args.calc_s)
    results, threads, t0 = [], [], time.monotonic()
    for ronda in range(args.rondas):
        for i in range(args.alumnos):
            delay = ronda * args.pausa_s + args.dispersion_s * i / max(1, args.alumnos)
            t = threading.Thread(target=one_request, args=(port, results, t0, delay))
            t.start()
            threads.append(t)
    for t in threads:
        t.join()
    gw.shutdown()

    total = len(results)
    counts = Counter(str(r[0]) for r in results)
    ok = [r[1] for r in results if r[0] == 200]
    print(f'Clase de {args.alumnos} alumnos · {args.rondas} ronda(s) · cálculo simulado de {args.calc_s:g} s · {total} pedidos')
    for status, n in sorted(counts.items()):
        print(f'  {status:<34} {n:>4}  ({100 * n / total:.0f} %)')
    if ok:
        ok.sort()
        print(f'  Espera de los que sí calcularon: mediana {statistics.median(ok):.1f} s · '
              f'p90 {ok[int(0.9 * (len(ok) - 1))]:.1f} s · máxima {ok[-1]:.1f} s')
    print(f'  Resueltos: {len(ok)} de {total}')


if __name__ == '__main__':
    main()
