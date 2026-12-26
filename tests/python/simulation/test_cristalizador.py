"""Contrato del cristalizador (0.81.0). Usa la operación Crystallizer de DWSIM (docs/soluciones-salinas.md); acá se reproduce
su balance de masa con la curva de solubilidad en un motor de prueba."""
import unittest
from crystallizer import CrystallizerError, csat, fit_curve, points, properties, saturation_temperature
from server import InputError, ports, simulate, validate_graph

CATALOG = {'compounds': ['Water', 'Potassium Nitrate'], 'models': ['NRTL'], 'engine': 'DWSIM 10.2.15'}
DATA = [(0, 13.3), (10, 20.9), (20, 31.6), (30, 45.8), (40, 63.9), (50, 85.5), (60, 110), (70, 138), (80, 169), (90, 202), (100, 246)]
KNO3 = 0.4819  # fracción másica de la alimentación a 100 °C
TOTAL = 100 / 3600  # kg/s


def node(**extra):
    data = {'id': 'cr', 'type': 'Crystallizer', 'name': 'CR-1 · Cristalizador', 'solute': 'Potassium Nitrate', 'solvent': 'Water', 'temperature_C': 30,
            'solubility': [{'T_C': t, 'g_per_100g': s} for t, s in DATA]}
    data.update(extra)
    return data


def graph(**extra):
    return {'compounds': ['Water', 'Potassium Nitrate'], 'model': 'NRTL', 'nodes': [
        {'id': 'feed', 'type': 'MaterialStream', 'name': 'F1', 'temperature_C': 100, 'pressure_kPa': 101.325, 'mass_flow': TOTAL,
         'composition': {'Water': 1 - KNO3, 'Potassium Nitrate': KNO3}},
        node(**extra), {'id': 'crystals', 'type': 'MaterialStream', 'name': 'P1 · Cristales'}, {'id': 'liquor', 'type': 'MaterialStream', 'name': 'P2 · Aguas madres'}],
        'edges': [{'from': 'feed', 'to': 'cr'}, {'from': 'cr', 'to': 'crystals', 'fromIndex': 0}, {'from': 'cr', 'to': 'liquor', 'fromIndex': 1}]}


def stream(solute, water, h=0.0, s=0.0):
    total = solute + water
    return {'mass_flow_kg_s': total, 'temperature_K': 373.15, 'phases': [{'name': 'Mixture', 'enthalpy_kJ_kg': h, 'entropy_kJ_kgK': s,
            'compounds': {'Water': {'mass_fraction': water / total if total else 0}, 'Potassium Nitrate': {'mass_fraction': solute / total if total else 0}}}]}


class Stub:
    def __init__(self): self.props = None
    def get_catalog(self): return CATALOG
    def call(self, tool, **kw):
        if tool == 'dwsim_flowsheet_create': return {'flowsheet_id': 'a'}
        if tool == 'dwsim_unitop_set' and kw['name'].startswith('CR-1'): self.props = kw['properties']
        if tool == 'dwsim_solve_run': return {'ok': True}
        if tool == 'dwsim_unitop_get_results': return {'calculated': True, 'error': '', 'properties': {}}
        if tool == 'dwsim_stream_get_results':
            solute, water = TOTAL * KNO3, TOTAL * (1 - KNO3)
            p = self.props
            sat = p['Sol_A'] + p['Sol_B'] * (p['OperatingT_K'] - 298.15) + p['Sol_C'] * (p['OperatingT_K'] - 298.15) ** 2
            liquor = min(solute, sat * water)
            if kw['name'].startswith('P1'): return stream(solute - liquor, 0, 2720.0, 9.87)   # base propia del sólido puro en DWSIM
            if kw['name'].startswith('P2'): return stream(liquor, water, -71.2, -0.26)
            if 'referencia' in kw['name']: return stream(0, 1, -60.0, -0.2)
            return stream(solute, water)
        return {}


class CrystallizerContract(unittest.TestCase):
    def test_ports(self):
        self.assertEqual(ports('Crystallizer'), {'in': ('material', 1), 'out': ('material', 2)})

    def test_fit_and_saturation_temperature(self):
        fit = fit_curve(points(node()))
        self.assertLess(fit['max_error_pct'], 3)
        self.assertAlmostEqual(csat(fit, 30) * 100, 45.8, delta=1.5)
        t = saturation_temperature(node(), KNO3 / (1 - KNO3))
        self.assertAlmostEqual(t, 55, delta=2)

    def test_properties_for_dwsim(self):
        p = properties(node())
        self.assertEqual((p['Mode'], p['SoluteCompound'], p['SolventCompound']), (0, 'Potassium Nitrate', 'Water'))
        self.assertAlmostEqual(p['OperatingT_K'], 303.15)

    def test_validation(self):
        validate_graph(graph(), CATALOG)
        for extra, text in (({'solute': 'Water'}, 'distintos'), ({'solute': 'Otro'}, 'soluto'), ({'temperature_C': 150}, 'fuera de la curva'),
                            ({'solubility': DATA[:2]}, 'al menos 3'), ({'solubility': [{'T_C': 0, 'g_per_100g': 1}, {'T_C': 0, 'g_per_100g': 2}, {'T_C': 5, 'g_per_100g': 3}]}, 'misma temperatura')):
            with self.assertRaisesRegex(InputError, text): validate_graph(graph(**extra), CATALOG)

    def test_felder_cooling_crystallization(self):
        engine = Stub()
        result = simulate(engine, graph())
        data = result['equipment']['cr']['crystallization']
        self.assertAlmostEqual(data['crystals_kg_s'] * 3600, 24.5, delta=1.0)
        self.assertAlmostEqual(data['liquor_g_per_100g'], data['solubility_g_per_100g'], places=6)
        self.assertAlmostEqual(data['saturation_temperature_C'], 55, delta=2)
        self.assertAlmostEqual(data['feed_temperature_C'], 100, places=6)
        self.assertAlmostEqual(result['balances'][0]['mass_residual'], 0, places=12)

    def test_crystal_enthalpy_uses_the_solution_basis_and_the_energy_balance_cools(self):
        result = simulate(Stub(), graph())
        crystals = result['streams']['crystals']['phases'][0]
        liquor = result['streams']['liquor']
        w_s = liquor['phases'][0]['compounds']['Potassium Nitrate']['mass_fraction']
        w_w = 1 - w_s
        self.assertAlmostEqual(crystals['enthalpy_kJ_kg'], (-71.2 - w_w * -60.0) / w_s, places=9)
        self.assertAlmostEqual(crystals['entropy_kJ_kgK'], (-0.26 - w_w * -0.2) / w_s, places=9)
        self.assertLess(crystals['enthalpy_kJ_kg'], 100)   # ya no 2720 kJ/kg
        self.assertNotIn('referencia', ' '.join(result['streams']))


if __name__ == '__main__': unittest.main()
