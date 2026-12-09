#!/usr/bin/env python3
"""Sonda real de la columna shortcut (0.63) con el motor DWSIM MCP local.

Uso: python3 tools/probe_columna_063.py --token-file RUTA_AL_TOKEN [--url http://127.0.0.1:5901/mcp]
Valida el ejemplo benceno/tolueno contra Fenske con presiones de vapor de Antoine (cálculo independiente).
"""
import argparse, math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from server import RemoteMcpEngine, simulate

# Antoine, log10(P/mmHg) = A - B/(C + T/°C): benceno y tolueno (NIST/Yaws, rango 1 atm)
ANTOINE = {'Benzene': (6.90565, 1211.033, 220.790), 'Toluene': (6.95464, 1344.800, 219.482)}


def psat(compound, t_c):
    a, b, c = ANTOINE[compound]
    return 10 ** (a - b / (c + t_c))


def graph(reflux=2.0, light='Benzene', heavy='Toluene', pressure=101.325, lk_b=0.01, hk_d=0.01):
    return {'title': 'sonda', 'compounds': ['Benzene', 'Toluene'], 'model': 'Peng-Robinson (PR)', 'nodes': [
        {'id': 'f', 'type': 'MaterialStream', 'name': 'Alimentación', 'temperature_C': 80, 'pressure_kPa': pressure, 'mass_flow': 1,
         'composition': {'Benzene': 0.5, 'Toluene': 0.5}, 'composition_basis': 'molar', 'flash_spec': 'TP'},
        {'id': 'c', 'type': 'ShortcutColumn', 'name': 'Columna', 'light_key': light, 'heavy_key': heavy, 'lk_in_bottoms': lk_b, 'hk_in_distillate': hk_d,
         'reflux_ratio': reflux, 'condenser_pressure_kPa': pressure, 'reboiler_pressure_kPa': pressure, 'condenser_type': 'total'},
        {'id': 'd', 'type': 'MaterialStream', 'name': 'Destilado'}, {'id': 'b', 'type': 'MaterialStream', 'name': 'Fondo'}],
        'edges': [{'from': 'f', 'to': 'c'}, {'from': 'c', 'to': 'd', 'fromIndex': 0}, {'from': 'c', 'to': 'b', 'fromIndex': 1}]}


def mole(result, ident, compound):
    return result['streams'][ident]['phases'][0]['compounds'][compound]['mole_fraction']


def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--token-file', required=True); parser.add_argument('--url', default='http://127.0.0.1:5901/mcp')
    args = parser.parse_args()
    engine = RemoteMcpEngine(args.token_file, args.url)
    failures = 0
    def check(title, ok, detail):
        nonlocal failures
        failures += not ok
        print(('OK   ' if ok else 'FALLA') + ' ' + title + ' · ' + detail)
    result = simulate(engine, graph())
    s = result['equipment']['c']['shortcut']
    d, b = result['streams']['d'], result['streams']['b']
    check('Balance global de masa', abs(d['mass_flow_kg_s'] + b['mass_flow_kg_s'] - 1) < 1e-6, f"D={d['mass_flow_kg_s']:.4f} B={b['mass_flow_kg_s']:.4f} kg/s")
    check('Especificaciones de claves', abs(mole(result, 'b', 'Benzene') - 0.01) < 2e-3 and abs(mole(result, 'd', 'Toluene') - 0.01) < 2e-3,
          f"xLK,fondo={mole(result, 'b', 'Benzene'):.4f} xHK,destilado={mole(result, 'd', 'Toluene'):.4f}")
    t_mean = (d['temperature_K'] + b['temperature_K']) / 2 - 273.15
    alpha = (psat('Benzene', d['temperature_K'] - 273.15) * psat('Benzene', b['temperature_K'] - 273.15)) ** .5 / (psat('Toluene', d['temperature_K'] - 273.15) * psat('Toluene', b['temperature_K'] - 273.15)) ** .5
    nmin = math.log((mole(result, 'd', 'Benzene') / mole(result, 'd', 'Toluene')) * (mole(result, 'b', 'Toluene') / mole(result, 'b', 'Benzene'))) / math.log(alpha)
    check('Nmín de Fenske (Antoine, α media geométrica)', abs(s['min_stages'] - nmin) / nmin < 0.08, f"motor={s['min_stages']:.2f} Fenske={nmin:.2f} α={alpha:.3f} T media={t_mean:.1f} °C")
    check('Reflujo mínimo razonable', 0.8 < s['min_reflux'] < 1.6, f"Rmín={s['min_reflux']:.3f} etapas={s['stages']:.2f} etapa de alimentación={s['feed_stage']:.2f}")
    check('Cargas de condensador y reboiler', s['condenser_duty_kW'] > 0 and s['reboiler_duty_kW'] > 0, f"Qc={s['condenser_duty_kW']:.1f} kW Qr={s['reboiler_duty_kW']:.1f} kW")
    try:
        simulate(engine, graph(reflux=0.5)); check('Reflujo por debajo del mínimo se rechaza', False, 'no falló')
    except Exception as error: check('Reflujo por debajo del mínimo se rechaza', 'Rmín' in str(error) and 'Columna' in str(error), str(error)[:120])
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
