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

    def test_con_varios_cierres_queda_el_ultimo(self):
        class Motor:
            def __init__(self): self.version = 0
            def call(self, tool, **arguments):
                if tool == 'dwsim_flowsheet_get_xml':
                    self.version += 1
                    return {'xml': '<v%d/>' % self.version}
                return {}
        captura = contrastar.CapturaXml(Motor())
        captura.call('dwsim_flowsheet_close', flowsheet_id='f1')
        captura.call('dwsim_flowsheet_close', flowsheet_id='f2')
        self.assertEqual(captura.xml, '<v2/>')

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

    def test_casos_disponibles(self):
        self.assertEqual(list(contrastar.DIRECTOS), [f'{n:02d}' for n in range(6, 17)])
        self.assertEqual(list(contrastar.APARTE), ['21', '22', '23'])
        self.assertEqual(contrastar.elegir(''), list(contrastar.DIRECTOS))
        for archivo in contrastar.CASOS.values():
            self.assertTrue((ROOT / 'site' / 'examples' / f'{archivo}.json').is_file(), archivo)



class BorrarSalidasTests(unittest.TestCase):
    def test_borra_producto_y_conserva_alimentacion(self):
        import xml.etree.ElementTree as ET
        xml = (ROOT / 'site/examples/dwsim/WaterEthanol.dwxml').read_text(encoding='utf-8')
        graph = {'nodes': [{'id': 'e1', 'type': 'MaterialStream', 'name': 'Entrada 1'}, {'id': 'm', 'type': 'Mixer', 'name': 'M'},
                           {'id': 's', 'type': 'MaterialStream', 'name': 'Salida 1'}],
                 'edges': [{'from': 'e1', 'to': 'm'}, {'from': 'm', 'to': 's'}]}
        # Se trata a «Entrada 2» como corriente de producto para comprobar que se borra aunque traiga resultados.
        graph['nodes'].append({'id': 'e2', 'type': 'MaterialStream', 'name': 'Entrada 2'})
        graph['edges'].append({'from': 'm', 'to': 'e2'})
        limpio, borradas = contrastar.borrar_salidas(xml, graph)
        self.assertEqual(borradas, 2)
        root = ET.fromstring(limpio)
        tags = {g.findtext('Name'): g.findtext('Tag') for g in root.findall('./GraphicObjects/GraphicObject')}
        masa = {}
        for obj in root.findall('./SimulationObjects/SimulationObject'):
            if 'MaterialStream' in obj.findtext('Type', ''):
                fase = next(p for p in obj.findall('./Phases/Phase') if p.findtext('ID') == '0')
                masa[tags[obj.findtext('Name')]] = fase.findall('Properties')[-1].findtext('massflow')
        self.assertEqual(masa['Entrada 2'], '0')
        self.assertEqual(masa['Entrada 1'], '1')

    def test_falla_si_no_encuentra_las_corrientes(self):
        xml = (ROOT / 'site/examples/dwsim/mix.dwxml').read_text(encoding='utf-8')
        graph = {'nodes': [{'id': 'x', 'type': 'MaterialStream', 'name': 'No existe'}, {'id': 'm', 'type': 'Mixer', 'name': 'M'}],
                 'edges': [{'from': 'm', 'to': 'x'}]}
        with self.assertRaises(RuntimeError):
            contrastar.borrar_salidas(xml, graph)


class InternosTests(unittest.TestCase):
    def xml(self, m_n='16.05', temperatura='353.02'):
        return ('<R><GraphicObjects><GraphicObject><Name>c1</Name><Tag>T-101</Tag></GraphicObject></GraphicObjects><SimulationObjects>'
                '<SimulationObject><Name>c1</Name><Type>DWSIM.UnitOperations.UnitOperations.ShortcutColumn</Type>'
                f'<m_N>{m_n}</m_N><m_Nmin>9.5</m_Nmin><m_Rmin>1.15</m_Rmin><m_Qc>535.2</m_Qc><m_Qb>565.4</m_Qb></SimulationObject>'
                '<SimulationObject><Name>c2</Name><Type>DWSIM.UnitOperations.UnitOperations.DistillationColumn</Type><Stages>'
                f'<Stage><Name>E1</Name><P>101325</P><T>{temperatura}</T></Stage></Stages></SimulationObject>'
                '</SimulationObjects></R>')

    def comparar(self, a, b):
        import tempfile
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = Path(carpeta) / 'b.dwxml'; ruta.write_text(b, encoding='utf-8')
            return contrastar.comparar_internos(a, ruta)

    def test_coinciden(self):
        informe, fallas = self.comparar(self.xml(), self.xml())
        self.assertEqual(fallas, [])
        self.assertEqual(informe['T-101']['tipo'], 'ShortcutColumn')

    def test_detecta_diferencia_en_la_shortcut(self):
        _, fallas = self.comparar(self.xml(), self.xml(m_n='17.5'))
        self.assertTrue(any('m_N' in f for f in fallas))

    def test_detecta_diferencia_en_el_perfil(self):
        _, fallas = self.comparar(self.xml(), self.xml(temperatura='353.5'))
        self.assertTrue(any('E1' in f for f in fallas))


if __name__ == '__main__':
    unittest.main()
