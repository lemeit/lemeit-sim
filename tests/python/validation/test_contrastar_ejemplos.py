import importlib.util
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
spec = importlib.util.spec_from_file_location('contrastar_ejemplos', ROOT / 'tools' / 'contrastar_ejemplos.py')
contrastar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(contrastar)


class MotorFalso:
    def __init__(self, exported):
        self.exported, self.llamadas = exported, []

    def call(self, tool, **arguments):
        self.llamadas.append(tool)
        return self.exported if tool == 'dwsim_flowsheet_get_xml' else {}


class CapturaXmlTests(unittest.TestCase):
    def test_guarda_el_xml_antes_de_cerrar(self):
        motor = MotorFalso({'xml': '<x/>'})
        captura = contrastar.CapturaXml(motor)
        captura.call('dwsim_flowsheet_close', flowsheet_id='f1')
        self.assertEqual(captura.xml, '<x/>')
        self.assertEqual(motor.llamadas, ['dwsim_flowsheet_get_xml', 'dwsim_flowsheet_close'])

    def test_marca_xml_truncado(self):
        captura = contrastar.CapturaXml(MotorFalso({'xml': '<x', 'truncated': True}))
        captura.call('dwsim_flowsheet_close', flowsheet_id='f1')
        self.assertTrue(captura.truncated)
        self.assertIsNone(captura.xml)


def corriente(t=300.0):
    return {'temperature_K': t, 'pressure_Pa': 1e5, 'mass_flow_kg_s': 1.0, 'enthalpy_kJ_kg': 10.0, 'density_kg_m3': 1.0,
            'phases': [{'name': 'Overall', 'fraction': 1, 'compounds': {'Water': {'mass_fraction': 1.0}}}]}


class CompararTests(unittest.TestCase):
    graph = {'compounds': ['Water'], 'nodes': [
        {'id': 'a', 'type': 'MaterialStream', 'name': 'A'}, {'id': 'u', 'type': 'Heater', 'name': 'H'},
        {'id': 'b', 'type': 'MaterialStream', 'name': 'B'}],
        'edges': [{'from': 'a', 'to': 'u'}, {'from': 'u', 'to': 'b'}]}

    def datos(self, t_b):
        ref = {'temperature_K': 300.0, 'pressure_Pa': 1e5, 'mass_flow_kg_s': 1.0, 'enthalpy_kJ_kg': 10.0, 'density_kg_m3': 1.0,
               'vapor_fraction': 0.0, 'composition': {'Water': 1.0}}
        engine = {'streams': {'a': corriente(), 'b': corriente(t_b)},
                  'balances': [{'id': 'u', 'reactive': False, 'heat_to_fluid_kW': 0.0}]}
        return engine, {'A': dict(ref), 'B': dict(ref)}

    def test_cumple_cuando_coinciden(self):
        engine, desktop = self.datos(300.0)
        self.assertTrue(contrastar.comparar(self.graph, engine, desktop, {})['cumple'])

    def test_informa_la_diferencia_fuera_de_tolerancia(self):
        engine, desktop = self.datos(300.5)
        resultado = contrastar.comparar(self.graph, engine, desktop, {})
        self.assertFalse(resultado['cumple'])
        self.assertTrue(any('temperature_K' in texto for texto in resultado['incumplimientos']))

    def test_casos_disponibles_son_del_06_al_16(self):
        self.assertEqual(list(contrastar.DIRECTOS), [f'{n:02d}' for n in range(6, 17)])
        for archivo in contrastar.DIRECTOS.values():
            self.assertTrue((ROOT / 'site' / 'examples' / f'{archivo}.json').is_file(), archivo)


if __name__ == '__main__':
    unittest.main()
