#!/usr/bin/env python3
"""Sonda real de la columna rigurosa (0.63.1) con el motor DWSIM MCP local.

Uso: python3 tools/probe_columna_0631.py --token-file RUTA_AL_TOKEN [--url http://127.0.0.1:5901/mcp]
Contrasta el caso benceno/tolueno con balances de materia y energía y con el diseño de la columna shortcut.
"""
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from server import RemoteMcpEngine, simulate
import probe_columna_063 as shortcut


def graph(**kw):
    g = shortcut.graph()
    node = {'id': 'c', 'type': 'RigorousColumn', 'name': 'Columna', 'stages': 20, 'feed_stage': 10, 'condenser_spec': 'reflux_ratio', 'condenser_value': 2,
            'reboiler_spec': 'bottoms_mol_s', 'reboiler_value': 5.8737, 'condenser_pressure_kPa': 101.325, 'reboiler_pressure_kPa': 101.325}
    node.update(kw)
    g['nodes'][1] = node
    return g


def purity(result):
    return result['streams']['d']['phases'][0]['compounds']['Benzene']['mole_fraction']


def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--token-file', required=True); parser.add_argument('--url', default='http://127.0.0.1:5901/mcp')
    args = parser.parse_args()
    engine = RemoteMcpEngine(args.token_file, args.url)
    failures = 0
    def check(title, ok, detail):
        nonlocal failures
        failures += not ok
        print(('OK   ' if ok else 'FALLA') + ' ' + title + ' · ' + detail)
    base = simulate(engine, graph())
    r = base['equipment']['c']['rigorous']
    check('Balance de masa', abs(base['balances'][0]['mass_residual']) < 1e-5, f"residuo {base['balances'][0]['mass_residual']:.2e} kg/s")
    d, b = base['streams']['d'], base['streams']['b']
    check('Caudal de fondo fijado (5,8737 mol/s)', abs(b['molar_flow_mol_s'] - 5.8737) < 1e-3, f"B={b['molar_flow_mol_s']:.4f} mol/s")
    check('Energía: Qr − Qc = calor neto al fluido', abs(r['reboiler_duty_kW'] - r['condenser_duty_kW'] - base['balances'][0]['heat_to_fluid_kW']) < 0.5,
          f"Qr−Qc={r['reboiler_duty_kW'] - r['condenser_duty_kW']:.2f} kW, fluido={base['balances'][0]['heat_to_fluid_kW']:.2f} kW")
    check('Pureza cercana al diseño shortcut (99 %)', 0.985 < purity(base) < 0.995, f"xD={purity(base):.4f}")
    check('Perfil de temperatura creciente de cabeza a fondo', all(x <= y + 1e-9 for x, y in zip(r['stage_temperatures_C'], r['stage_temperatures_C'][1:])), f"{r['stage_temperatures_C'][0]:.2f} → {r['stage_temperatures_C'][-1]:.2f} °C")
    more = simulate(engine, graph(stages=24, feed_stage=12))
    check('Más etapas, mayor pureza', purity(more) > purity(base), f"20→{purity(base):.4f}, 24→{purity(more):.4f}")
    duty = simulate(engine, graph(reboiler_spec='reboiler_duty_kW', reboiler_value=r['reboiler_duty_kW']))
    check('Especificar la carga del reboiler reproduce el caso', abs(purity(duty) - purity(base)) < 1e-3, f"xD={purity(duty):.4f}")
    pressure = simulate(engine, graph(condenser_pressure_kPa=100, reboiler_pressure_kPa=120))
    check('Presión creciente hacia el fondo sube la temperatura de fondo', pressure['equipment']['c']['rigorous']['stage_temperatures_C'][-1] > r['stage_temperatures_C'][-1], 'T fondo con 120 kPa mayor que con 101,325 kPa')
    try:
        simulate(engine, graph(reboiler_value=50)); check('Caudal de fondo imposible se informa', False, 'no falló')
    except Exception as error: check('Caudal de fondo imposible se informa', 'no convergió' in str(error), str(error)[:100])
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
