"""Sonda del evaporador y de la dilución (0.77.0) con el motor DWSIM real por HTTP (servicio dwsim-mcp de Debian o del contenedor).

Calcula los ejemplos 28 y 29 y variantes (modos agua evaporada, calor y temperatura, dos efectos en serie, agua de mar
fuera de rango) y mezcladores que diluyen hasta una concentración de salida,
comprueba balances y concentraciones, y guarda los resultados para las pruebas sin motor.

Uso:
    dwsim-mcp --http --host 127.0.0.1 --port 5901 --token-file <token>
    python tools/probe_evaporador.py --token-file <token> --out docs/validation/evaporator-0.77.0-debian.json
"""
import argparse, copy, json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import InputError, RemoteMcpEngine, simulate  # noqa: E402


def example(name):
    return json.loads((ROOT / 'site/examples' / f'{name}.json').read_text(encoding='utf-8'))


def cases():
    sea, sugar = example('SeawaterEvaporator'), example('SugarVacuumEvaporator')
    yield 'seawater_7pct', sea, None
    yield 'sugar_vacuum_60pct', sugar, None
    g = copy.deepcopy(sugar); g['nodes'][1]['pressure_kPa'] = 101.325
    yield 'sugar_atmospheric_60pct', g, None
    g = copy.deepcopy(sugar); g['nodes'][1].update(calc_mode='duty', duty_kW=1000)
    yield 'sugar_vacuum_duty_1000kW', g, None
    g = copy.deepcopy(sugar); g['nodes'][1].update(calc_mode='temperature', outlet_C=61)
    yield 'sugar_vacuum_61C', g, None
    g = copy.deepcopy(sea); g['nodes'][1]['concentrate_pct'] = 20
    yield 'seawater_target_out_of_range', g, 'vale hasta 12 %'
    g = copy.deepcopy(sea); g['nodes'][1].update(calc_mode='duty', duty_kW=2500)
    yield 'seawater_duty_out_of_range', g, 'Seawater vapor pressure did not converge'
    g = copy.deepcopy(sugar); g['nodes'][1]['pressure_kPa'] = 200
    yield 'feed_below_operating_pressure', g, 'menos que la presión de operación'
    # Dos efectos en serie: el concentrado del primero alimenta al segundo (sin integración térmica).
    g = copy.deepcopy(sugar); first = g['nodes'][1]; first.update(pressure_kPa=60, concentrate_pct=30)
    g['nodes'] += [{'id': 'evap2', 'type': 'Evaporator', 'name': 'EV-2 · Segundo efecto', 'pressure_kPa': 20, 'calc_mode': 'concentration', 'concentrate_pct': 60, 'x': 900, 'y': 300},
                   {'id': 'vapor2', 'type': 'MaterialStream', 'name': 'P3 · Vapor 2', 'x': 1100, 'y': 200},
                   {'id': 'syrup', 'type': 'MaterialStream', 'name': 'P4 · Jarabe', 'x': 1100, 'y': 450}]
    g['edges'] += [{'from': 'concentrate', 'to': 'evap2'}, {'from': 'evap2', 'to': 'vapor2', 'fromIndex': 0}, {'from': 'evap2', 'to': 'syrup', 'fromIndex': 1}]
    yield 'sugar_two_effects', g, None
    # Agua evaporada fijada (0.77.0): 0,75 kg/s de 1 kg/s al 15 % deja 0,25 kg/s al 60 %.
    g = copy.deepcopy(sugar); g['nodes'][1].update(calc_mode='evaporated', evaporated_kg_s=0.75)
    yield 'sugar_vacuum_evaporated_075', g, None
    g = copy.deepcopy(sugar); g['nodes'][1].update(calc_mode='evaporated', evaporated_kg_s=0.9)
    yield 'evaporated_more_than_water', g, 'de agua evaporada, pero la alimentación trae'
    # Dilución (0.77.0): jarabe al 60 % + agua → 20 %; hacen falta 2 kg/s de agua por kg/s de jarabe.
    yield 'syrup_dilution_20pct', dilution('NRTL', 'Sucrose', 0.6, 20), None
    yield 'brine_dilution_10pct', dilution('NRTL', 'Sodium Chloride', 0.25, 10), None
    yield 'dilution_out_of_range', dilution('NRTL', 'Sucrose', 0.6, 70), 'debe quedar entre'
    # Evaporar y volver a diluir: el concentrado del evaporador entra al mezclador.
    g = copy.deepcopy(sugar)
    g['nodes'] += [{'id': 'water', 'type': 'MaterialStream', 'name': 'F2 · Agua', 'temperature_C': 25, 'pressure_kPa': 101.325, 'mass_flow': 1, 'composition': {'Water': 1, 'Sucrose': 0}},
                   {'id': 'mix', 'type': 'Mixer', 'name': 'M-1 · Dilución', 'dilute_with': 'water', 'dilute_pct': 40},
                   {'id': 'diluted', 'type': 'MaterialStream', 'name': 'P3 · Jarabe al 40 %'}]
    g['edges'] += [{'from': 'concentrate', 'to': 'mix'}, {'from': 'water', 'to': 'mix', 'toIndex': 1}, {'from': 'mix', 'to': 'diluted'}]
    yield 'evaporate_then_dilute', g, None


def dilution(model, solute, fraction, target_pct):
    return {'compounds': ['Water', solute], 'model': model,
            'nodes': [{'id': 'conc', 'type': 'MaterialStream', 'name': 'F1 · Solución concentrada', 'temperature_C': 25, 'pressure_kPa': 101.325, 'mass_flow': 1, 'composition': {'Water': 1 - fraction, solute: fraction}},
                      {'id': 'water', 'type': 'MaterialStream', 'name': 'F2 · Agua', 'temperature_C': 25, 'pressure_kPa': 101.325, 'mass_flow': 1, 'composition': {'Water': 1, solute: 0}},
                      {'id': 'mix', 'type': 'Mixer', 'name': 'M-1 · Dilución', 'dilute_with': 'water', 'dilute_pct': target_pct},
                      {'id': 'out', 'type': 'MaterialStream', 'name': 'P1 · Solución diluida'}],
            'edges': [{'from': 'conc', 'to': 'mix'}, {'from': 'water', 'to': 'mix', 'toIndex': 1}, {'from': 'mix', 'to': 'out'}]}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--token-file', required=True); p.add_argument('--url', default='http://127.0.0.1:5901/mcp')
    p.add_argument('--out', type=Path, default=ROOT / 'docs/validation/evaporator-0.77.0-debian.json')
    args = p.parse_args()
    engine = RemoteMcpEngine(args.token_file, args.url)
    out = {}
    for name, graph, expected_error in cases():
        try:
            result = simulate(engine, graph)
        except InputError as error:
            assert expected_error and expected_error in str(error), (name, str(error))
            out[name] = {'graph': graph, 'error': str(error)}
            print(f'{name}: error esperado · {error}', flush=True)
            continue
        assert not expected_error, (name, 'se esperaba un error')
        for b in result['balances']:
            assert abs(b['mass_residual']) <= 1e-8 * b['mass_in'], (name, b)
        for node in graph['nodes']:
            if node['type'] != 'Evaporator': continue
            e = result['equipment'][node['id']]['evaporator']
            if node.get('calc_mode', 'concentration') == 'concentration':
                assert math.isclose(e['concentrate_solids_pct'], node['concentrate_pct'], abs_tol=0.05), (name, e)
                solids_in = e['feed_solids_pct'] * (e['vapor_kg_s'] + e['concentrate_kg_s'])
                assert math.isclose(solids_in, e['concentrate_solids_pct'] * e['concentrate_kg_s'], rel_tol=1e-4), (name, e)
            print(f"{name} · {node['name']}: {e['pressure_kPa']:.3f} kPa, {e['temperature_C']:.2f} °C (agua {e['water_boiling_C']:.2f} °C), "
                  f"vapor {e['vapor_kg_s']:.4f} kg/s, concentrado {e['concentrate_kg_s']:.4f} kg/s al {e['concentrate_solids_pct']:.3f} %, Q {e['heat_kW']:.1f} kW", flush=True)
        for node in graph['nodes']:
            if node['type'] != 'Mixer' or not node.get('dilute_with'): continue
            d = result['equipment'][node['id']]['dilution']
            assert math.isclose(d['outlet_solids_pct'], node['dilute_pct'], abs_tol=0.05), (name, d)
            print(f"{name} · {node['name']}: agua de dilución {d['water_kg_s']:.5f} kg/s, salida al {d['outlet_solids_pct']:.4f} %", flush=True)
        out[name] = {'graph': graph, 'result': result}
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps({'portal': '0.77.0', 'engine': 'DWSIM 10.2.15 (dwsim-mcp, Debian amd64)', 'cases': out}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('Guardado en', args.out)


if __name__ == '__main__':
    main()
