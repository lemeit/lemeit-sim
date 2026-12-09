#!/usr/bin/env python3
"""Sonda real de los bloques Ajuste (0.62) y Especificación (0.62.1) con el motor DWSIM MCP local.

Uso: python3 tools/probe_ajuste_062.py --token-file RUTA_AL_TOKEN [--url http://127.0.0.1:5901/mcp]
"""
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from server import RemoteMcpEngine, simulate

WATER = {'compounds': ['Water'], 'model': 'Steam Tables (IAPWS-IF97)', 'title': 'sonda'}


def stream(ident, name, **kw):
    node = {'id': ident, 'type': 'MaterialStream', 'name': name, 'temperature_C': 20, 'pressure_kPa': 200, 'mass_flow': 1, 'composition': {'Water': 1}}
    node.update(kw)
    return node


def adjust(**kw):
    block = {'id': 'a1', 'type': 'Adjust', 'name': 'Ajuste 1', 'tolerance': 1e-4}
    block.update(kw)
    return block


def cases():
    yield ('Mezcla a 50 °C variando el caudal frío', dict(WATER, nodes=[stream('h', 'Caliente', temperature_C=90), stream('c', 'Fria'), {'id': 'm', 'type': 'Mixer', 'name': 'M'}, {'id': 'o', 'type': 'MaterialStream', 'name': 'Mezcla'},
           adjust(manipulated_node='c', manipulated_field='mass_flow', controlled_node='o', controlled_quantity='temperature_C', target=50, min=0.1, max=10)],
           edges=[{'from': 'h', 'to': 'm', 'toIndex': 0}, {'from': 'c', 'to': 'm', 'toIndex': 1}, {'from': 'm', 'to': 'o'}]),
           lambda r: abs(r['adjusts'][0]['manipulated']['value'] - 4 / 3) < 0.02 and abs(r['streams']['o']['temperature_K'] - 323.15) < 1e-2)
    yield ('Calentador: calor necesario para salir a 80 °C', dict(WATER, nodes=[stream('f', 'F'), {'id': 'k', 'type': 'Heater', 'name': 'K', 'calc_mode': 'duty', 'duty_kW': 100}, {'id': 'o', 'type': 'MaterialStream', 'name': 'O'},
           adjust(manipulated_node='k', manipulated_field='duty_kW', controlled_node='o', controlled_quantity='temperature_C', target=80, min=1, max=2000)],
           edges=[{'from': 'f', 'to': 'k'}, {'from': 'k', 'to': 'o'}]),
           lambda r: abs(r['adjusts'][0]['manipulated']['value'] - 251) < 5 and abs(r['streams']['o']['temperature_K'] - 353.15) < 1e-2)
    yield ('Divisor: fracción para obtener 0,3 kg/s', dict(WATER, nodes=[stream('f', 'F'), {'id': 's', 'type': 'Splitter', 'name': 'S', 'split': 0.5}, {'id': 'p', 'type': 'MaterialStream', 'name': 'P'}, {'id': 'q', 'type': 'MaterialStream', 'name': 'Q'},
           adjust(manipulated_node='s', manipulated_field='split', controlled_node='p', controlled_quantity='mass_flow_kg_s', target=0.3, min=0.01, max=0.99)],
           edges=[{'from': 'f', 'to': 's'}, {'from': 's', 'to': 'p', 'fromIndex': 0}, {'from': 's', 'to': 'q', 'fromIndex': 1}]),
           lambda r: abs(r['adjusts'][0]['manipulated']['value'] - 0.3) < 1e-3)
    yield ('Bomba: presión de salida para 0,2 kW', dict(WATER, nodes=[stream('f', 'F'), {'id': 'b', 'type': 'Pump', 'name': 'B', 'outlet_pressure_kPa': 500, 'efficiency_pct': 75}, {'id': 'o', 'type': 'MaterialStream', 'name': 'O'},
           adjust(manipulated_node='b', manipulated_field='outlet_pressure_kPa', controlled_node='b', controlled_quantity='energy_to_fluid_kW', target=0.2, min=210, max=3000)],
           edges=[{'from': 'f', 'to': 'b'}, {'from': 'b', 'to': 'o'}]),
           lambda r: abs(r['balances'][0]['heat_to_fluid_kW'] - 0.2) < 1e-3)
    yield ('Especificación: caudal frío = 0,02 · T de la mezcla', dict(WATER, nodes=[stream('h', 'Caliente', temperature_C=90), stream('c', 'Fria'), {'id': 'm', 'type': 'Mixer', 'name': 'M'}, {'id': 'o', 'type': 'MaterialStream', 'name': 'O'},
           adjust(id='s1', type='Spec', name='Especificación 1', manipulated_node='c', manipulated_field='mass_flow', controlled_node='o', controlled_quantity='temperature_C', slope=0.02, intercept=0, min=0.05, max=10, tolerance=1e-6)],
           edges=[{'from': 'h', 'to': 'm', 'toIndex': 0}, {'from': 'c', 'to': 'm', 'toIndex': 1}, {'from': 'm', 'to': 'o'}]),
           lambda r: abs(r['adjusts'][0]['manipulated']['value'] - 0.02 * (r['streams']['o']['temperature_K'] - 273.15)) < 1e-4 and abs(r['streams']['o']['temperature_K'] - 273.15 - 53.74) < 0.5)


def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--token-file', required=True); parser.add_argument('--url', default='http://127.0.0.1:5901/mcp')
    args = parser.parse_args()
    engine = RemoteMcpEngine(args.token_file, args.url)
    failures = 0
    for title, graph, check in cases():
        try:
            result = simulate(engine, graph)
            report = result['adjusts'][0]
            ok = bool(check(result))
            detail = f"{report['manipulated']['label']} = {report['manipulated']['value']:.5g} {report['manipulated']['unit']} en {report['iterations']} iteraciones"
        except Exception as error:
            ok, detail = False, str(error)
        failures += not ok
        print(('OK   ' if ok else 'FALLA') + ' ' + title + ' · ' + detail)
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
