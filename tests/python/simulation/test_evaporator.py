"""Contrato del evaporador (0.76.0). tools/probe_evaporador.py grabó los resultados del motor real que se reproducen acá."""
import copy, json, math, unittest
from pathlib import Path
from evaporator import EvaporatorError, required_vapor_fraction, saturation_temperature_C, tighten_flash
from server import InputError, ports, simulate, validate_graph

ROOT = Path(__file__).resolve().parents[3]
RECORDED = json.loads((ROOT / 'docs/validation/evaporator-0.76.0-debian.json').read_text(encoding='utf-8'))['cases']
CATALOG = {'compounds': ['Water', 'Salt', 'Sucrose', 'Sodium Chloride', 'Ethanol'], 'models': ['NRTL', 'Seawater IAPWS-08'], 'engine': 'DWSIM 10.2.15'}
XML = '<Flowsheet><FlashSettings><Setting Name="PHFlash_External_Loop_Tolerance" Value="0.0001" /><Setting Name="PHFlash_Internal_Loop_Tolerance" Value="0.0001" /><Setting Name="PTFlash_External_Loop_Tolerance" Value="0.0001" /><Setting Name="PTFlash_Internal_Loop_Tolerance" Value="0.0001" /></FlashSettings></Flowsheet>'


def example(name):
    return json.loads((ROOT / 'site/examples' / f'{name}.json').read_text(encoding='utf-8'))


class Stub:
    """Motor de prueba: devuelve las corrientes y el equipo que calculó DWSIM para el caso grabado."""
    def __init__(self, case):
        self.result, self.calls, self.graph = copy.deepcopy(RECORDED[case]['result']), [], RECORDED[case]['graph']
        self.names = {n['name']: n['id'] for n in self.graph['nodes']}
    def get_catalog(self): return CATALOG
    def call(self, tool, **kw):
        self.calls.append((tool, kw))
        if tool in ('dwsim_flowsheet_create', 'dwsim_flowsheet_load'): return {'flowsheet_id': 'test'}
        if tool == 'dwsim_flowsheet_get_xml': return {'xml': XML, 'truncated': False}
        if tool == 'dwsim_solve_run': return {'ok': True}
        if tool == 'dwsim_stream_get_results': return self.result['streams'][self.names[kw['name']]]
        if tool == 'dwsim_unitop_get_results':
            unit = copy.deepcopy(self.result['equipment'][self.names[kw['name']]]); unit.pop('evaporator', None); return unit
        return {}
    def sets(self, name): return [kw['properties'] for t, kw in self.calls if t == 'dwsim_unitop_set' and kw['name'] == name]


class EvaporatorContract(unittest.TestCase):
    def test_ports_and_examples_validate(self):
        self.assertEqual(ports('Evaporator'), {'in': ('material', 1), 'out': ('material', 2)})
        for name in ('SeawaterEvaporator', 'SugarVacuumEvaporator'): validate_graph(example(name), CATALOG)

    def test_invalid_inputs(self):
        cases = [('pressure_kPa', 0), ('pressure_kPa', float('nan')), ('concentrate_pct', 0), ('concentrate_pct', 100), ('calc_mode', 'magic')]
        for key, value in cases:
            with self.subTest(key=key, value=value):
                g = example('SugarVacuumEvaporator'); g['nodes'][1][key] = value
                with self.assertRaises(InputError): validate_graph(g, CATALOG)
        g = example('SugarVacuumEvaporator'); g['nodes'][1].update(calc_mode='duty')
        with self.assertRaisesRegex(InputError, 'calor entregado'): validate_graph(g, CATALOG)

    def test_requires_water_and_one_outlet_each(self):
        g = example('SugarVacuumEvaporator'); g['compounds'] = ['Ethanol', 'Sucrose']
        for n in g['nodes']:
            if 'composition' in n: n['composition'] = {'Ethanol': 0.85, 'Sucrose': 0.15}
        with self.assertRaisesRegex(InputError, 'agregá agua'): validate_graph(g, CATALOG)
        g = example('SugarVacuumEvaporator'); g['edges'] = g['edges'][:2]
        with self.assertRaisesRegex(InputError, 'concentrado'): validate_graph(g, CATALOG)

    def test_seawater_limited_to_12_percent(self):
        g = example('SeawaterEvaporator'); g['nodes'][1]['concentrate_pct'] = 15
        with self.assertRaisesRegex(InputError, '12 %'): validate_graph(g, CATALOG)

    def test_water_saturation_temperature(self):
        self.assertAlmostEqual(saturation_temperature_C(101325), 99.974, places=3)
        self.assertAlmostEqual(saturation_temperature_C(20000), 60.059, places=3)
        self.assertIsNone(saturation_temperature_C(100))

    def test_required_vapor_fraction(self):
        feed = RECORDED['seawater_7pct']['result']['streams']['feed']
        vf = required_vapor_fraction(feed, 7, 'EV')
        self.assertAlmostEqual(vf * feed['molar_flow_mol_s'] * 18.01528 / 1000, 0.5, places=9)
        with self.assertRaisesRegex(EvaporatorError, 'debe superar'): required_vapor_fraction(feed, 3, 'EV')

    def test_tighten_flash(self):
        patched = tighten_flash(XML)
        self.assertEqual(patched.count('Value="1E-08"'), 4)
        with self.assertRaises(EvaporatorError): tighten_flash('<Flowsheet/>')

    def test_seawater_native_objects_and_summary(self):
        engine = Stub('seawater_7pct'); result = simulate(engine, example('SeawaterEvaporator'))
        added = [(kw['type'], kw['name']) for t, kw in engine.calls if t == 'dwsim_unitop_add']
        self.assertEqual(added, [('Valve', 'EV-1 · Evaporador · válvula'), ('Heater', 'EV-1 · Evaporador · calentador'), ('Vessel', 'EV-1 · Evaporador')] * 2)  # dos pasadas
        self.assertEqual(engine.sets('EV-1 · Evaporador · válvula')[-1], {'CalcMode': 'OutletPressure', 'PROP_VA_2': 1.01325})
        heater = engine.sets('EV-1 · Evaporador · calentador')
        self.assertEqual(heater[0]['OutletVaporFraction'], 0.0)  # primera pasada
        self.assertAlmostEqual(heater[-1]['OutletVaporFraction'], 0.5124056, places=6)  # fracción molar vaporizada
        loaded = [t for t, _ in engine.calls if t == 'dwsim_flowsheet_load']
        self.assertEqual(len(loaded), 2)  # una recarga con flash ajustado por pasada
        feed_link = [kw for t, kw in engine.calls if t == 'dwsim_unitop_connect' and kw.get('feed_stream') == 'F1 · Agua de mar']
        self.assertEqual(feed_link[0]['unitop'], 'EV-1 · Evaporador · válvula')
        e = result['equipment']['evap']['evaporator']
        self.assertAlmostEqual(e['concentrate_solids_pct'], 7, places=5)
        self.assertAlmostEqual(e['vapor_kg_s'], 0.5, places=6)
        self.assertAlmostEqual(e['boiling_point_rise_K'], 1.137, places=3)
        self.assertLess(abs(result['balances'][0]['mass_residual']), 1e-8)
        self.assertTrue(math.isclose(result['balances'][0]['heat_to_fluid_kW'], e['heat_kW'], rel_tol=1e-9))

    def test_duty_mode_single_pass(self):
        engine = Stub('sugar_vacuum_duty_1000kW'); g = RECORDED['sugar_vacuum_duty_1000kW']['graph']
        result = simulate(engine, g)
        self.assertEqual(engine.sets('EV-1 · Evaporador al vacío · calentador'), [{'CalcMode': 'HeatAdded', 'DeltaQ': 1000}])
        self.assertAlmostEqual(result['equipment']['evap']['evaporator']['heat_kW'], 1000, places=2)

    def test_feed_below_operating_pressure(self):
        engine = Stub('sugar_vacuum_duty_1000kW'); g = copy.deepcopy(RECORDED['sugar_vacuum_duty_1000kW']['graph'])
        g['nodes'][1]['pressure_kPa'] = 200
        with self.assertRaisesRegex(InputError, 'agregá una bomba'): simulate(engine, g)

    def test_unreached_concentration_rejected(self):
        engine = Stub('seawater_7pct')
        engine.result['streams']['concentrate']['phases'][0]['compounds']['Water']['mass_fraction'] = 0.95
        with self.assertRaisesRegex(InputError, 'no alcanzó la concentración'): simulate(engine, example('SeawaterEvaporator'))

    def test_seawater_brine_over_limit_rejected(self):
        engine = Stub('sugar_vacuum_duty_1000kW'); g = copy.deepcopy(RECORDED['sugar_vacuum_duty_1000kW']['graph'])
        g['model'] = 'Seawater IAPWS-08'; g['compounds'] = ['Water', 'Salt']
        g['nodes'][0]['composition'] = {'Water': 0.85, 'Salt': 0.15}
        for stream in engine.result['streams'].values():
            for phase in stream['phases']: phase['compounds']['Salt'] = phase['compounds'].pop('Sucrose')
        with self.assertRaisesRegex(InputError, 'vale hasta 12 %'): simulate(engine, g)


if __name__ == '__main__':
    unittest.main()
