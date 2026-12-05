#!/usr/bin/env python3
"""Sonda real de los modos de cálculo de mezclador, divisor, calentador, enfriador y válvula (0.59).

Habla directamente con el servicio DWSIM MCP local (mismo motor 10.2.15 en Windows, Debian y la nube).
No despliega ni reinicia nada. Uso:
  python3 tools/probe_servicios_059.py --token-file RUTA_AL_TOKEN [--url http://127.0.0.1:5901/mcp]
"""
import argparse, json, sys, urllib.request
from pathlib import Path

def make_call(url, token):
    def rpc(method, params=None):
        request = urllib.request.Request(url, data=json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or {}}).encode(),
                                         headers={'Content-Type': 'application/json', 'X-MCP-Token': token})
        with urllib.request.urlopen(request, timeout=90) as response:
            return json.load(response)
    def call(tool, **arguments):
        reply = rpc('tools/call', {'name': tool, 'arguments': arguments})
        if 'error' in reply: raise RuntimeError(reply['error'].get('message'))
        return json.loads(reply['result']['content'][0]['text'])
    return call

def sandbox(call, build):
    fid = call('dwsim_flowsheet_create', name='sonda 0.59')['flowsheet_id']
    c = lambda tool, **kw: call(tool, flowsheet_id=fid, **kw)
    try:
        c('dwsim_thermo_add_compounds', names=['Water'])
        c('dwsim_thermo_set_property_package', name='Steam Tables (IAPWS-IF97)')
        return build(c)
    finally:
        call('dwsim_flowsheet_close', flowsheet_id=fid)

def feed(c, name, T=25, P=101.325, m=1):
    c('dwsim_stream_add_material', name=name, temperature_K=T + 273.15, pressure_Pa=P * 1000, mass_flow_kg_s=m, composition={'Water': 1})

def run_single(call, unit, props, Pin=101.325):
    def build(c):
        feed(c, 'IN', 25, Pin); c('dwsim_unitop_add', type=unit, name='U'); c('dwsim_stream_add_material', name='OUT')
        c('dwsim_unitop_connect', unitop='U', feed_stream='IN', feed_port=0)
        c('dwsim_unitop_connect', unitop='U', product_stream='OUT', product_port=0)
        c('dwsim_unitop_set', name='U', properties=props); c('dwsim_solve_run', timeout_s=30)
        o = c('dwsim_stream_get_results', name='OUT')
        return {'T': o['temperature_K'] - 273.15, 'P': o['pressure_Pa'] / 1000,
                'vf': next((p['fraction'] for p in o['phases'] if p['name'] == 'Vapor'), 0.0)}
    return sandbox(call, build)

def run_split(call, props):
    def build(c):
        feed(c, 'IN'); c('dwsim_unitop_add', type='Splitter', name='S')
        for n in ('O1', 'O2'): c('dwsim_stream_add_material', name=n)
        c('dwsim_unitop_connect', unitop='S', feed_stream='IN', feed_port=0)
        c('dwsim_unitop_connect', unitop='S', product_stream='O1', product_port=0)
        c('dwsim_unitop_connect', unitop='S', product_stream='O2', product_port=1)
        c('dwsim_unitop_set', name='S', properties=props); c('dwsim_solve_run', timeout_s=30)
        return [c('dwsim_stream_get_results', name=n)['mass_flow_kg_s'] for n in ('O1', 'O2')]
    return sandbox(call, build)

def run_mix(call, mode):
    def build(c):
        feed(c, 'A', 25, 300); feed(c, 'B', 25, 150); c('dwsim_unitop_add', type='Mixer', name='M'); c('dwsim_stream_add_material', name='O')
        c('dwsim_unitop_connect', unitop='M', feed_stream='A', feed_port=0); c('dwsim_unitop_connect', unitop='M', feed_stream='B', feed_port=1)
        c('dwsim_unitop_connect', unitop='M', product_stream='O', product_port=0)
        c('dwsim_unitop_set', name='M', properties={'PressureCalculation': mode}); c('dwsim_solve_run', timeout_s=30)
        return c('dwsim_stream_get_results', name='O')['pressure_Pa'] / 1000
    return sandbox(call, build)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--token-file', type=Path, required=True); ap.add_argument('--url', default='http://127.0.0.1:5901/mcp')
    args = ap.parse_args(); call = make_call(args.url, args.token_file.read_text(encoding='utf-8').strip())
    close = lambda a, b, tol: abs(a - b) <= tol
    checks = {}
    h = lambda **p: run_single(call, 'Heater', p)
    checks['Calentador · temperatura de salida 70 °C'] = close(h(CalcMode='OutletTemperature', OutletTemperature=343.15)['T'], 70, .01)
    checks['Calentador · calor agregado 100 kW → +23,9 °C (1 kg/s de agua)'] = close(h(CalcMode='HeatAdded', DeltaQ=100)['T'], 48.93, .05)
    checks['Calentador · variación de temperatura +20 °C'] = close(h(CalcMode='TemperatureChange', DeltaT=20)['T'], 45, .01)
    checks['Calentador · fracción de vapor 0,5 a 1 atm'] = close(h(CalcMode='OutletVaporFraction', OutletVaporFraction=.5)['vf'], .5, .01)
    checks['Calentador · caída de presión 10 kPa (DeltaP en Pa)'] = close(h(CalcMode='OutletTemperature', OutletTemperature=343.15, DeltaP=10000)['P'], 91.325, .01)
    checks['Enfriador · temperatura de salida 5 °C'] = close(run_single(call, 'Cooler', {'CalcMode': 'OutletTemperature', 'OutletTemperature': 278.15})['T'], 5, .01)
    checks['Enfriador · calor retirado 50 kW → −11,95 °C'] = close(run_single(call, 'Cooler', {'CalcMode': 'HeatRemoved', 'DeltaQ': 50})['T'], 25 - 50 / 4.18, .2)
    v = lambda **p: run_single(call, 'Valve', p, Pin=500)
    checks['Válvula · caída de presión 100 kPa (DeltaP en Pa)'] = close(v(CalcMode='DeltaP', DeltaP=100000)['P'], 400, .01)
    checks['Válvula · presión de salida 200 kPa (PROP_VA_2 en bar)'] = close(v(CalcMode='OutletPressure', PROP_VA_2=2)['P'], 200, .01)
    checks['Válvula · Kv líquido 50 con apertura 100 %'] = 480 < v(CalcMode='Kv_Liquid', Kv=50, OpeningPct=100)['P'] < 500
    s = lambda **p: run_split(call, p)
    checks['Divisor · razón 0,3'] = close(s(OperationMode='SplitRatios', SR1=.3)[0], .3, 1e-6)
    checks['Divisor · caudal másico fijo en la salida 1 (0,25 kg/s)'] = close(s(OperationMode='StreamMassFlowSpec', StreamFlowSpec=.25)[0], .25, 1e-6)
    checks['Divisor · caudal molar fijo en la salida 1 (5 mol/s de agua)'] = close(s(OperationMode='StreamMoleFlowSpec', StreamFlowSpec=5)[0], .09008, 1e-4)
    checks['Mezclador · presión de salida promedio'] = close(run_mix(call, 'Average'), 225, .01)
    checks['Mezclador · presión de salida máxima'] = close(run_mix(call, 'Maximum'), 300, .01)
    checks['Mezclador · presión de salida mínima'] = close(run_mix(call, 'Minimum'), 150, .01)
    for label, ok in checks.items(): print(('OK   ' if ok else 'FALLA'), label)
    return 0 if all(checks.values()) else 1

if __name__ == '__main__':
    try: sys.exit(main())
    except Exception as exc:
        print(f'ERROR: {type(exc).__name__}: {exc}', file=sys.stderr); sys.exit(1)
