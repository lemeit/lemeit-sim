import copy
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from recycle import RecycleError, find_tear_edges, solve_general_recycle  # noqa: E402
from crystallizer import csat, fit_curve, points  # noqa: E402

COMPOUNDS = ['Air', 'Water']
KEEP = {'Air': 0.8, 'Water': 0.5}   # fracción de cada componente que vuelve


def graph():
    ms = lambda i, **k: dict({'id': i, 'type': 'MaterialStream', 'name': i, 'x': 0, 'y': 0}, **k)
    return {
        'compounds': COMPOUNDS, 'model': 'NRTL',
        'nodes': [
            ms('fresh', mass_flow=1.0, composition={'Air': 0.9, 'Water': 0.1}, temperature_C=25, pressure_kPa=101.325),
            {'id': 'm1', 'type': 'Mixer', 'name': 'M', 'x': 0, 'y': 0},
            ms('mixed'),
            {'id': 'c1', 'type': 'ComponentSeparator', 'name': 'C', 'x': 0, 'y': 0, 'to_outlet1': {'Air': 80, 'Water': 50}},
            ms('recycle'), ms('purge'),
        ],
        'edges': [
            {'from': 'fresh', 'to': 'm1'}, {'from': 'm1', 'to': 'mixed'}, {'from': 'mixed', 'to': 'c1'},
            {'from': 'c1', 'to': 'recycle'}, {'from': 'c1', 'to': 'purge', 'fromIndex': 1},
            {'from': 'recycle', 'to': 'm1', 'toIndex': 1},
        ],
    }


def stream(flows, t=40.0, p=101.325):
    mass = sum(flows.values())
    return {'mass_flow_kg_s': mass, 'temperature_K': t + 273.15, 'pressure_Pa': p * 1000,
            'phases': [{'compounds': {c: {'mass_fraction': f / mass} for c, f in flows.items()}}]}


class FakeEngine:
    def __init__(self):
        self.calls = 0

    def __call__(self, torn):
        self.calls += 1
        virtual = next(n for n in torn['nodes'] if n['id'].startswith('tearRecycle'))
        fresh = next(n for n in torn['nodes'] if n['id'] == 'fresh')
        mixed = {c: fresh['mass_flow'] * fresh['composition'][c] + virtual['mass_flow'] * virtual['composition'][c] for c in COMPOUNDS}
        recycle = {c: KEEP[c] * mixed[c] for c in COMPOUNDS}
        purge = {c: mixed[c] - recycle[c] for c in COMPOUNDS}
        return {'elapsed_s': 0.1, 'streams': {'mixed': stream(mixed), 'recycle': stream(recycle), 'purge': stream(purge)}}


class GeneralRecycleTest(unittest.TestCase):
    def test_find_tear_edge_in_loop(self):
        tears = find_tear_edges(graph())
        self.assertEqual([(t['from'], t['to']) for t in tears], [('recycle', 'm1')])

    def test_tear_when_back_edge_starts_at_equipment(self):
        g = graph()
        # El recorrido empieza en el mezclador (sin corrientes de entrada propias): el lazo se corta igual en la corriente.
        g['nodes'].sort(key=lambda n: n['id'] != 'm1')
        tears = find_tear_edges(g)
        self.assertEqual(len(tears), 1)
        self.assertEqual(tears[0]['to'], 'm1')

    def test_acyclic_graph_has_no_tears(self):
        g = graph()
        g['edges'] = [e for e in g['edges'] if e['from'] != 'recycle']
        self.assertEqual(find_tear_edges(g), [])

    def test_converges_to_analytic_solution_with_few_engine_calls(self):
        engine = FakeEngine()
        result = solve_general_recycle(graph(), engine)
        # Solución analítica: R = k (F + R) → R = k F / (1 − k) por componente.
        air = 0.9 * 0.8 / (1 - 0.8)
        water = 0.1 * 0.5 / (1 - 0.5)
        recycle = result['streams']['recycle']
        self.assertAlmostEqual(recycle['mass_flow_kg_s'], air + water, places=6)
        self.assertAlmostEqual(recycle['phases'][0]['compounds']['Air']['mass_fraction'], air / (air + water), places=6)
        self.assertEqual(result['recycle']['mode'], 'general_material')
        self.assertLessEqual(result['recycle']['iterations'], 6)
        self.assertEqual(result['recycle']['tear_streams'], ['recycle'])
        self.assertFalse([k for k in result['streams'] if k.startswith('tearRecycle')])

    def test_reports_non_convergence(self):
        def never(torn):
            virtual = next(n for n in torn['nodes'] if n['id'].startswith('tearRecycle'))
            flows = {c: virtual['mass_flow'] * virtual['composition'][c] * 2 + 1 for c in COMPOUNDS}
            return {'elapsed_s': 0, 'streams': {'recycle': stream(flows)}}
        with self.assertRaises(RecycleError):
            solve_general_recycle(graph(), never, max_iterations=4)

    def test_input_graph_is_not_modified(self):
        g = graph()
        before = copy.deepcopy(g)
        solve_general_recycle(g, FakeEngine())
        self.assertEqual(g, before)


MW = {'Air': 28.96, 'Water': 18.015, 'Potassium Chromate': 194.19}


def balance_engine(torn):
    """Resuelve solo los balances de materia (mezclador, separador de componentes, divisor) de un grafo abierto."""
    comps = torn['compounds']
    vals = {}
    for n in torn['nodes']:
        if n['type'] == 'MaterialStream' and n.get('mass_flow') is None and n.get('molar_flow') is not None:
            moles = {c: n['molar_flow'] * n['composition'][c] for c in comps}      # mol/s (composición molar)
            vals[n['id']] = {c: moles[c] * MW[c] / 1000 for c in comps}
        elif n['type'] == 'MaterialStream' and n.get('mass_flow') is not None:
            vals[n['id']] = {c: n['mass_flow'] * n['composition'][c] for c in comps}
    edges = torn['edges']
    changed = True
    while changed:
        changed = False
        for n in torn['nodes']:
            if n['type'] == 'MaterialStream' or n['id'] in vals:
                continue
            ins = [e for e in edges if e['to'] == n['id']]
            if not all(e['from'] in vals for e in ins):
                continue
            tot = {c: sum(vals[e['from']][c] for e in ins) for c in comps}
            outs = sorted([e for e in edges if e['from'] == n['id']], key=lambda e: e.get('fromIndex', 0))
            if n['type'] == 'Mixer':
                vals[outs[0]['to']] = tot
            elif n['type'] == 'ComponentSeparator':
                first = {c: tot[c] * n['to_outlet1'].get(c, 0) / 100 for c in comps}
                vals[outs[0]['to']] = first
                vals[outs[1]['to']] = {c: tot[c] - first[c] for c in comps}
            elif n['type'] == 'Evaporator':
                # Modo concentración: sale agua pura por el vapor y el concentrado queda con el % de sólidos pedido.
                solids = sum(v for c, v in tot.items() if c != 'Water')
                water_left = solids * (100 - n['concentrate_pct']) / n['concentrate_pct']
                vapor = {c: (max(tot[c] - water_left, 0.0) if c == 'Water' else 0.0) for c in comps}
                vals[outs[0]['to']] = vapor
                vals[outs[1]['to']] = {c: tot[c] - vapor[c] for c in comps}
            elif n['type'] == 'Crystallizer':
                # Balance con la curva de solubilidad: aguas madres saturadas a la temperatura de operación.
                fit = fit_curve(points(n))
                saturated = csat(fit, n['temperature_C']) * tot[n['solvent']]
                crystals_solute = max(tot[n['solute']] - saturated, 0.0)
                crystals = {c: (crystals_solute if c == n['solute'] else 0.0) for c in comps}
                vals[outs[0]['to']] = crystals
                vals[outs[1]['to']] = {c: tot[c] - crystals[c] for c in comps}
            elif n['type'] == 'Splitter':
                vals[outs[0]['to']] = {c: tot[c] * n['split'] for c in comps}
                vals[outs[1]['to']] = {c: tot[c] * (1 - n['split']) for c in comps}
            vals[n['id']] = True
            changed = True
    streams = {i: stream(v) for i, v in vals.items() if isinstance(v, dict) and sum(v.values()) > 0}
    return {'elapsed_s': 0.0, 'streams': streams}


class FelderExample451Test(unittest.TestCase):
    def test_example_matches_the_book_balances(self):
        example = json.loads((ROOT / 'site' / 'examples' / 'Felder4_5_1.json').read_text(encoding='utf-8'))
        result = solve_general_recycle(example, balance_engine)
        moles = lambda sid, c: result['streams'][sid]['mass_flow_kg_s'] * result['streams'][sid]['phases'][0]['compounds'][c]['mass_fraction'] * 1000 / MW[c] * 60
        total = lambda sid: sum(moles(sid, c) for c in ('Air', 'Water'))
        self.assertAlmostEqual(total('fresh'), 102.4, delta=0.05)       # mol/min de aire fresco
        self.assertAlmostEqual(total('c2'), 392.5, delta=0.05)
        self.assertAlmostEqual(moles('c3', 'Water'), 2.4, delta=0.05)    # agua condensada
        self.assertAlmostEqual(total('recycle'), 290.1, delta=0.1)
        self.assertAlmostEqual(total('prod'), 100.0, delta=1e-6)
        self.assertAlmostEqual(moles('c2', 'Water') / total('c2'), 0.023, places=5)
        self.assertAlmostEqual(moles('c4', 'Water') / total('c4'), 0.017, places=5)
        self.assertLessEqual(result['recycle']['iterations'], 8)


class FelderExample452Test(unittest.TestCase):
    def test_example_matches_the_book_balances(self):
        example = json.loads((ROOT / 'site' / 'examples' / 'Felder4_5_2.json').read_text(encoding='utf-8'))
        result = solve_general_recycle(example, balance_engine)
        kgh = lambda sid: result['streams'][sid]['mass_flow_kg_s'] * 3600
        frac = lambda sid, c: result['streams'][sid]['phases'][0]['compounds'][c]['mass_fraction']
        self.assertAlmostEqual(kgh('vap'), 2950, delta=3)          # agua evaporada (libro: 2950 kg/h)
        self.assertAlmostEqual(kgh('crys') + kgh('ret'), 1547.5, delta=3)  # torta = cristales + solución retenida
        self.assertAlmostEqual(kgh('crys'), 1470, delta=5)         # cristales (libro: 1470 kg/h)
        self.assertAlmostEqual(kgh('ret'), 77.5, delta=1)          # solución retenida en la torta
        self.assertAlmostEqual(kgh('recycle'), 5650, delta=5)
        self.assertAlmostEqual(kgh('c3'), 7200, delta=5)
        self.assertAlmostEqual(kgh('c1'), 10150, delta=5)
        self.assertAlmostEqual(kgh('recycle') / 4500, 1.26, delta=0.005)
        self.assertAlmostEqual(frac('c3', 'Potassium Chromate'), 0.494, places=4)
        self.assertAlmostEqual(frac('recycle', 'Potassium Chromate'), 0.364, delta=0.0005)
        solute = lambda sid: kgh(sid) * frac(sid, 'Potassium Chromate')
        self.assertAlmostEqual((solute('crys') + solute('ret')) / (kgh('crys') + kgh('ret')), 0.968, delta=0.001)
        self.assertLessEqual(result['recycle']['iterations'], 10)

    def test_example_uses_real_equipment_and_is_a_valid_graph(self):
        example = json.loads((ROOT / 'site' / 'examples' / 'Felder4_5_2.json').read_text(encoding='utf-8'))
        types = sorted(n['type'] for n in example['nodes'] if not n['type'].endswith('Stream'))
        self.assertEqual(types, ['Crystallizer', 'Evaporator', 'Mixer', 'Splitter'])
        self.assertEqual([(t['from'], t['to']) for t in find_tear_edges(example)], [('recycle', 'm1')])
        import server
        self.assertFalse([n for n in example['nodes'] if n['id'] in ('m2', 'cake')])
        server.validate_graph(copy.deepcopy(example), {'models': ['NRTL'], 'compounds': ['Water', 'Potassium Chromate']})


if __name__ == '__main__':
    unittest.main()
