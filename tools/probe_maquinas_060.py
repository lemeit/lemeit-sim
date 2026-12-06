#!/usr/bin/env python3
"""Sonda real de los modos de bomba, compresor, expansor e intercambiador (0.60).

Habla con el servicio DWSIM MCP local (mismo motor 10.2.15 en Windows, Debian y la nube). Uso:
  python3 tools/probe_maquinas_060.py --token-file RUTA_AL_TOKEN [--url http://127.0.0.1:5901/mcp]
"""
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from probe_servicios_059 import make_call, sandbox


def run_machine(call, unit, props, Tin, Pin):
    def build(c):
        c('dwsim_stream_add_material', name='IN', temperature_K=Tin + 273.15, pressure_Pa=Pin * 1000, mass_flow_kg_s=1, composition={'Water': 1})
        c('dwsim_unitop_add', type=unit, name='U'); c('dwsim_stream_add_material', name='OUT')
        c('dwsim_unitop_connect', unitop='U', feed_stream='IN', feed_port=0); c('dwsim_unitop_connect', unitop='U', product_stream='OUT', product_port=0)
        reply = c('dwsim_unitop_set', name='U', properties=props)
        if isinstance(reply, dict) and reply.get('error'): raise RuntimeError(reply['error'])
        c('dwsim_solve_run', timeout_s=30)
        out = c('dwsim_stream_get_results', name='OUT'); unit_res = c('dwsim_unitop_get_results', name='U')
        power = next((float(v['value']) for k, v in (unit_res.get('properties') or {}).items() if k in ('Power Required', 'Power Generated')), None)
        return {'T': out['temperature_K'] - 273.15, 'P': out['pressure_Pa'] / 1000, 'power': power}
    return sandbox(call, build)


def run_hx(call, props):
    def build(c):
        for n, T in (('H', 90), ('C', 20)):
            c('dwsim_stream_add_material', name=n, temperature_K=T + 273.15, pressure_Pa=300000, mass_flow_kg_s=1, composition={'Water': 1})
        c('dwsim_unitop_add', type='HeatExchanger', name='X')
        for n in ('HO', 'CO'): c('dwsim_stream_add_material', name=n)
        c('dwsim_unitop_connect', unitop='X', feed_stream='H', feed_port=0); c('dwsim_unitop_connect', unitop='X', feed_stream='C', feed_port=1)
        c('dwsim_unitop_connect', unitop='X', product_stream='HO', product_port=0); c('dwsim_unitop_connect', unitop='X', product_stream='CO', product_port=1)
        reply = c('dwsim_unitop_set', name='X', properties=props)
        if isinstance(reply, dict) and reply.get('error'): raise RuntimeError(reply['error'])
        c('dwsim_solve_run', timeout_s=40)
        h, o = c('dwsim_stream_get_results', name='HO'), c('dwsim_stream_get_results', name='CO')
        return {'Th': h['temperature_K'] - 273.15, 'Tc': o['temperature_K'] - 273.15, 'Ph': h['pressure_Pa'] / 1000, 'Pc': o['pressure_Pa'] / 1000}
    return sandbox(call, build)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--token-file', type=Path, required=True); ap.add_argument('--url', default='http://127.0.0.1:5901/mcp')
    args = ap.parse_args(); call = make_call(args.url, args.token_file.read_text(encoding='utf-8').strip())
    near = lambda a, b, tol: abs(a - b) <= tol
    pump = lambda **p: run_machine(call, 'Pump', p, 25, 101.325)
    comp = lambda **p: run_machine(call, 'Compressor', p, 150, 101.325)
    expa = lambda **p: run_machine(call, 'Expander', p, 250, 500)
    checks = {}
    checks['Bomba · ΔP 200 kPa (DeltaP en Pa)'] = near(pump(CalcMode='Delta_P', DeltaP=200000, Efficiency=75)['P'], 301.325, .01)
    checks['Bomba · potencia 1 kW → presión de salida ≈ 849 kPa'] = near(pump(CalcMode='Power', DeltaQ=1.0, Efficiency=75)['P'], 849.1, 1)
    checks['Compresor · ΔP 198,675 kPa'] = near(comp(CalcMode='Delta_P', DeltaP=198675, ProcessPath='Adiabatic', AdiabaticEfficiency=75)['P'], 300, .01)
    checks['Compresor · relación de presiones 3'] = near(comp(CalcMode='PressureRatio', PressureRatio=3, ProcessPath='Adiabatic', AdiabaticEfficiency=75)['P'], 303.975, .01)
    checks['Compresor · potencia requerida 50 kW'] = near(comp(CalcMode='PowerRequired', DeltaQ=50, ProcessPath='Adiabatic', AdiabaticEfficiency=75)['power'], 50, .01)
    adiabatic = comp(CalcMode='OutletPressure', POut=300000, ProcessPath='Adiabatic', AdiabaticEfficiency=75)
    polytropic = comp(CalcMode='OutletPressure', POut=300000, ProcessPath='Polytropic', PolytropicEfficiency=75)
    checks['Compresor · politrópico requiere más trabajo que adiabático con la misma eficiencia'] = polytropic['power'] > adiabatic['power']
    checks['Expansor · ΔP 400 kPa'] = near(expa(CalcMode='Delta_P', DeltaP=400000, AdiabaticEfficiency=80)['P'], 100, .01)
    checks['Expansor · potencia generada 50 kW'] = near(expa(CalcMode='PowerGenerated', DeltaQ=50, AdiabaticEfficiency=80)['power'], 50, .01)
    checks['Intercambiador · calor 40 kW'] = near(run_hx(call, {'CalculationMode': 'CalcBothTemp', 'HeatDuty': 40})['Th'], 80.48, .05)
    checks['Intercambiador · salida fría 50 °C → caliente 60,1 °C'] = near(run_hx(call, {'CalculationMode': 'CalcTempHotOut', 'ColdSideOutletTemperature': 323.15})['Th'], 60.09, .05)
    checks['Intercambiador · salida caliente 50 °C → fría 60,1 °C'] = near(run_hx(call, {'CalculationMode': 'CalcTempColdOut', 'HotSideOutletTemperature': 323.15})['Tc'], 60.09, .05)
    checks['Intercambiador · U 500 W/m²K y área 2 m²'] = near(run_hx(call, {'CalculationMode': 'CalcBothTemp_UA', 'Area': 2, 'OverallCoefficient': 500})['Th'], 76.54, .1)
    drops = run_hx(call, {'CalculationMode': 'CalcBothTemp', 'HeatDuty': 40, 'HotSidePressureDrop': 20000, 'ColdSidePressureDrop': 10000})
    checks['Intercambiador · caídas de presión 20 y 10 kPa (en Pa)'] = near(drops['Ph'], 280, .01) and near(drops['Pc'], 290, .01)
    counter = run_hx(call, {'CalculationMode': 'CalcBothTemp_UA', 'Area': 2, 'OverallCoefficient': 500, 'FlowDir': 'CounterCurrent'})
    parallel = run_hx(call, {'CalculationMode': 'CalcBothTemp_UA', 'Area': 2, 'OverallCoefficient': 500, 'FlowDir': 'CoCurrent'})
    checks['Intercambiador · a favor de la corriente transfiere menos que a contracorriente'] = parallel['Th'] > counter['Th']
    failed = [name for name, ok in checks.items() if not ok]
    for name, ok in checks.items(): print(('OK   ' if ok else 'FALLA'), name)
    print(f'{len(checks) - len(failed)}/{len(checks)} comprobaciones correctas')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
