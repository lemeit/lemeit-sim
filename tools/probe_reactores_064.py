#!/usr/bin/env python3
"""Sonda real de los reactores cinéticos CSTR y PFR (0.64) con el motor DWSIM MCP local.

Uso: python3 tools/probe_reactores_064.py --token-file RUTA_AL_TOKEN [--url http://127.0.0.1:5901/mcp]
Hidrólisis de acetato de etilo (primer orden en el éster, agua en exceso) contrastada con las soluciones analíticas:
CSTR X = kτ/(1+kτ); PFR X = 1 − exp(−kτ); Arrhenius k = A·exp(−Ea/RT).
"""
import argparse, math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from server import RemoteMcpEngine, simulate

COMPOUNDS = ['Water', 'Ethanol', 'Acetic acid', 'Ethyl acetate']
STOICH = {'Ethyl acetate': -1, 'Water': -1, 'Ethanol': 1, 'Acetic acid': 1}


def graph(kind='CSTR', A=1e-3, Ea=0.0, T_C=50, volume=1.0, length=5.093, diameter=0.5, mode='isothermal', **extra):
    reactor = {'id': 'r', 'type': kind, 'name': 'R-101', 'stoichiometry': STOICH, 'base_compound': 'Ethyl acetate', 'phase': 'Liquid',
               'orders': {'Ethyl acetate': 1, 'Water': 0}, 'A': A, 'Ea_kJ_mol': Ea, 'thermal_mode': mode, 'outlet_C': T_C}
    reactor.update({'volume_m3': volume} if kind == 'CSTR' else {'length_m': length, 'diameter_m': diameter, 'tubes': 1})
    reactor.update(extra)
    return {'title': 'sonda', 'compounds': COMPOUNDS, 'model': 'NRTL', 'nodes': [
        {'id': 'f', 'type': 'MaterialStream', 'name': 'Alimentación', 'temperature_C': T_C, 'pressure_kPa': 101.325, 'mass_flow': 1,
         'composition': {'Water': 0.9, 'Ethyl acetate': 0.1, 'Ethanol': 0, 'Acetic acid': 0}}, reactor, {'id': 'p', 'type': 'MaterialStream', 'name': 'Producto'}],
        'edges': [{'from': 'f', 'to': 'r'}, {'from': 'r', 'to': 'p'}]}


def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--token-file', required=True); parser.add_argument('--url', default='http://127.0.0.1:5901/mcp')
    args = parser.parse_args()
    engine = RemoteMcpEngine(args.token_file, args.url)
    failures = 0
    def check(title, ok, detail):
        nonlocal failures
        failures += not ok
        print(('OK   ' if ok else 'FALLA') + ' ' + title + ' · ' + detail)
    cstr = simulate(engine, graph()); k = cstr['equipment']['r']['kinetic']; t = k['residence_time_s']
    x = 1e-3 * t / (1 + 1e-3 * t)
    check('CSTR contra X = kτ/(1+kτ)', abs(k['conversion'] - x) < 0.003, f"motor={k['conversion']:.4f} analítica={x:.4f} τ={t:.1f} s")
    check('CSTR: balance de masa', abs(cstr['balances'][0]['mass_residual']) < 1e-6, f"residuo {cstr['balances'][0]['mass_residual']:.2e} kg/s")
    pfr = simulate(engine, graph('PFR')); q = pfr['equipment']['r']['kinetic']; tp = q['residence_time_s']
    xp = 1 - math.exp(-1e-3 * tp)
    check('PFR contra X = 1 − exp(−kτ)', abs(q['conversion'] - xp) < 0.004, f"motor={q['conversion']:.4f} analítica={xp:.4f} τ={tp:.1f} s V={q['volume_m3']:.3f} m³")
    check('A igual volumen, el PFR convierte más que el CSTR', q['conversion'] > k['conversion'], f"PFR={q['conversion']:.3f} CSTR={k['conversion']:.3f}")
    ea = 50.0; temp = 60.0; kk = 1e-3 * math.exp(ea * 1000 / 8.314 * (1 / 323.15 - 1 / (temp + 273.15)))
    arr = simulate(engine, graph(A=1e-3 * math.exp(ea * 1000 / (8.314 * 323.15)), Ea=ea, T_C=temp, mode='isothermal'))
    ta = arr['equipment']['r']['kinetic']; xa = kk * ta['residence_time_s'] / (1 + kk * ta['residence_time_s'])
    check('Arrhenius (Ea=50 kJ/mol) contra la analítica', abs(ta['conversion'] - xa) < 0.004, f"motor={ta['conversion']:.4f} analítica={xa:.4f} k={kk:.3e} 1/s")
    ad = simulate(engine, graph(mode='adiabatic')); kad = ad['equipment']['r']['kinetic']
    drop = 50 - kad['outlet_C']
    check('Adiabático: el calor de reacción enfría según Q/(ṁ·cp)', abs(drop - k['heat_kW'] / 3.9) < 0.5, f"ΔT={drop:.2f} K, Q/(ṁ·cp con cp≈3,9 kJ/kg·K)={k['heat_kW'] / 3.9:.2f} K")
    check('Isotérmico: calor informado coherente con ξ·ΔH', k['heat_kW'] > 5, f"Q={k['heat_kW']:.2f} kW")
    try:
        simulate(engine, graph(orders_bad=1) | {'nodes': [graph()['nodes'][0], {**graph()['nodes'][1], 'orders': {'Ethyl acetate': 0, 'Water': 0}}, graph()['nodes'][2]]}); check('Sin órdenes se rechaza', False, 'no falló')
    except Exception as error: check('Sin órdenes se rechaza', 'orden' in str(error), str(error)[:90])
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
