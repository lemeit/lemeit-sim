#!/usr/bin/env python3
"""Validación de los ejemplos 24 (CSTR) y 25 (PFR) con el motor DWSIM MCP real (0.68.0).

Uso: python3 tools/probe_ejemplos_24_25.py --token-file RUTA_AL_TOKEN [--url http://127.0.0.1:5901/mcp] [--json SALIDA]
Contrasta cada caso con la fórmula de primer orden y con los valores publicados por FOSSEE (IIT Bombay):
- 24: Process Simulation Lab (SASTRA), experimento 6, DWSIM 5.7: τ = 287,72 s, X = 58,99 %, Q = −2752,1 kW.
- 25: flowsheet «Ethylene Glycol Production» (FOSSEE 255), DWSIM 5.5: τ = 107,94 s, X = 41,99 %, Q = −702,67 kW.
"""
import argparse, json, math, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from server import RemoteMcpEngine, simulate

SOURCES = {
    'EthyleneGlycolCSTR': {'tau_s': 287.722348393377, 'conversion': (48.3692 - 19.8363) / 48.3692, 'heat_kW': -2752.126111061, 'dwsim': '5.7.7138'},
    'EthyleneGlycolPFR': {'tau_s': 107.939894893313, 'conversion': 8.3987 / 20.0, 'heat_kW': -702.670259165608, 'dwsim': '5.5.6886'},
}


def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--token-file', required=True); parser.add_argument('--url', default='http://127.0.0.1:5901/mcp'); parser.add_argument('--json')
    args = parser.parse_args()
    engine = RemoteMcpEngine(args.token_file, args.url)
    failures, record = 0, {}
    def check(title, ok, detail):
        nonlocal failures
        failures += not ok
        print(('OK   ' if ok else 'FALLA') + ' ' + title + ' · ' + detail)
    for name, source in SOURCES.items():
        graph = json.loads((ROOT / 'site' / 'examples' / f'{name}.json').read_text(encoding='utf-8'))
        reactor = next(n for n in graph['nodes'] if n['type'] in ('CSTR', 'PFR'))
        result = simulate(engine, graph)
        kin = result['equipment'][reactor['id']]['kinetic']
        k, tau, x = reactor['A'], kin['residence_time_s'], kin['conversion']
        formula = k * tau / (1 + k * tau) if reactor['type'] == 'CSTR' else 1 - math.exp(-k * tau)
        check(f'{name}: fórmula de primer orden', abs(x - formula) < 0.003, f'motor={x:.4f} fórmula={formula:.4f} τ={tau:.2f} s')
        check(f'{name}: fuente publicada (DWSIM {source["dwsim"]})', abs(x - source['conversion']) < 0.01, f'motor={x:.4f} fuente={source["conversion"]:.4f}')
        balance = result['balances'][0]
        check(f'{name}: balance de masa', abs(balance['mass_residual']) < 1e-6, f'residuo {balance["mass_residual"]:.1e} kg/s')
        product = result['streams']['prod']; flow = product['molar_flow_mol_s']
        record[name] = {'conversion': x, 'residence_time_s': tau, 'heat_kW': kin['heat_kW'], 'outlet_C': kin['outlet_C'],
                        'product_mol_s': {c: v['mole_fraction'] * flow for c, v in product['phases'][0]['compounds'].items()},
                        'product_mass_pct': {c: v['mass_fraction'] * 100 for c, v in product['phases'][0]['compounds'].items()},
                        'mass_residual_kg_s': balance['mass_residual'], 'formula': formula, 'source': source}
    if args.json: Path(args.json).write_text(json.dumps({'engine': 'DWSIM 10.2.15 (dwsim-mcp)', 'cases': record}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
