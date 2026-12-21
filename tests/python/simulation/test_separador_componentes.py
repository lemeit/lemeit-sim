"""Contrato del separador de componentes (0.80.0). tools/probe_separador_componentes_2.py comprobó con el motor real que
SepSpec="PercentInletMassFlow" con SpecValue en porcentaje y unidad «%» reparte como se pide; acá se reproduce con un motor de prueba."""
import copy, unittest
import xml.etree.ElementTree as ET
from separator import SeparatorError, apply_patches, separator_patch, summary
from server import InputError, ports, simulate, validate_graph

CATALOG = {'compounds': ['Water', 'Acetic acid', '1-hexanol'], 'models': ['NRTL'], 'engine': 'DWSIM 10.2.15'}
COMPOUNDS = ['Water', 'Acetic acid', '1-hexanol']
FEED = {'Water': 82.0, 'Acetic acid': 18.0, '1-hexanol': 14.33}  # kg/h
SPLIT = {'Water': 0, 'Acetic acid': 97.7, '1-hexanol': 100}
EXPORT = ('<Flowsheet><SimulationObjects><SimulationObject><Type>DWSIM.UnitOperations.UnitOperations.ComponentSeparator</Type>'
          '<SpecifiedStreamIndex>0</SpecifiedStreamIndex><Name>CS-uuid</Name><SeparationSpecs /></SimulationObject></SimulationObjects></Flowsheet>')


def graph(split=None):
    total = sum(FEED.values())
    return {'compounds': COMPOUNDS, 'model': 'NRTL', 'nodes': [
        {'id': 'feed', 'type': 'MaterialStream', 'name': 'F1 · Alimentación', 'temperature_C': 25, 'pressure_kPa': 101.325, 'mass_flow': total / 3600,
         'composition': {k: v / total for k, v in FEED.items()}},
        {'id': 'cs', 'type': 'ComponentSeparator', 'name': 'CS-1 · Extractor', 'to_outlet1': copy.deepcopy(split or SPLIT)},
        {'id': 'extract', 'type': 'MaterialStream', 'name': 'P1 · Extracto'}, {'id': 'raffinate', 'type': 'MaterialStream', 'name': 'P2 · Refinado'}],
        'edges': [{'from': 'feed', 'to': 'cs'}, {'from': 'cs', 'to': 'extract', 'fromIndex': 0}, {'from': 'cs', 'to': 'raffinate', 'fromIndex': 1}]}


def stream(flows):
    total = sum(flows.values())
    return {'mass_flow_kg_s': total / 3600, 'phases': [{'name': 'Mixture', 'enthalpy_kJ_kg': 0.0,
            'compounds': {c: {'mass_fraction': flows[c] / total if total else 0} for c in COMPOUNDS}}]}


class Stub:
    """Motor de prueba que reparte según el XML que recibe, como hace DWSIM."""
    def __init__(self): self.calls, self.loaded = [], None
    def get_catalog(self): return CATALOG
    def call(self, tool, **kw):
        self.calls.append((tool, kw))
        if tool == 'dwsim_flowsheet_create': return {'flowsheet_id': 'a'}
        if tool == 'dwsim_flowsheet_load':
            with open(kw['filepath'], encoding='utf-8') as handle: self.loaded = handle.read()
            return {'flowsheet_id': 'b'}
        if tool == 'dwsim_flowsheet_list_objects': return {'objects': [{'name': 'CS-1 · Extractor', 'id': 'CS-uuid'}]}
        if tool == 'dwsim_flowsheet_get_xml': return {'xml': EXPORT, 'truncated': False}
        if tool == 'dwsim_solve_run': return {'ok': True}
        if tool == 'dwsim_unitop_get_results': return {'calculated': True, 'error': '', 'properties': {}}
        if tool == 'dwsim_stream_get_results':
            specs = {s.get('ID'): float(s.get('SpecValue')) for s in ET.fromstring(self.loaded).iter('SeparationSpec')}
            first = {c: FEED[c] * specs[c] / 100 for c in COMPOUNDS}
            if kw['name'].startswith('F1'): return stream(FEED)
            return stream(first if kw['name'].startswith('P1') else {c: FEED[c] - first[c] for c in COMPOUNDS})
        return {}


class SeparatorContract(unittest.TestCase):
    def test_ports(self):
        self.assertEqual(ports('ComponentSeparator'), {'in': ('material', 1), 'out': ('material', 2)})

    def test_valid_graph(self): validate_graph(graph(), CATALOG)

    def test_invalid_inputs(self):
        for bad, text in ((dict(SPLIT, **{'Acetic acid': 101}), 'entre 0 y 100'), ({'Water': 0, 'Acetic acid': 50}, '1-hexanol'),
                          (dict(SPLIT, Ethanol=5), 'no están en el proceso'), (dict(SPLIT, Water='x'), 'entre 0 y 100')):
            with self.assertRaisesRegex(InputError, text): validate_graph(graph(bad), CATALOG)
        g = graph(); g['nodes'][1].pop('to_outlet1')
        with self.assertRaisesRegex(InputError, 'porcentaje'): validate_graph(g, CATALOG)
        g = graph(); g['edges'] = g['edges'][:2]; g['nodes'] = g['nodes'][:3]
        with self.assertRaisesRegex(InputError, 'conectá una alimentación'): validate_graph(g, CATALOG)

    def test_patch_writes_specs_in_xml(self):
        patched = apply_patches(EXPORT, {'CS-uuid': separator_patch(graph()['nodes'][1], COMPOUNDS)})
        rows = [dict(e.attrib) for e in ET.fromstring(patched).iter('SeparationSpec')]
        self.assertEqual([r['ID'] for r in rows], COMPOUNDS)
        self.assertEqual({r['SepSpec'] for r in rows}, {'PercentInletMassFlow'})
        self.assertEqual({r['SpecUnit'] for r in rows}, {'%'})
        self.assertEqual([float(r['SpecValue']) for r in rows], [0, 97.7, 100])
        with self.assertRaisesRegex(SeparatorError, 'No se encontró'): apply_patches(EXPORT, {'otro': lambda e: None})
        with self.assertRaisesRegex(SeparatorError, 'No se encontró'): apply_patches(EXPORT.replace('CS-uuid', 'x'), {'CS-uuid': lambda e: None})

    def test_felder_hexanol_extraction(self):
        engine = Stub()
        result = simulate(engine, graph())
        self.assertIn('<SeparationSpec ID="Acetic acid" CompID="Acetic acid" SepSpec="PercentInletMassFlow" SpecUnit="%" SpecValue="97.7" />', engine.loaded)
        sep = result['equipment']['cs']['separation']
        self.assertAlmostEqual(sep['Acetic acid']['outlet1_kg_s'] * 3600, 17.586, places=3)
        self.assertAlmostEqual(result['streams']['extract']['mass_flow_kg_s'] * 3600, 31.916, places=3)
        self.assertAlmostEqual(result['streams']['raffinate']['mass_flow_kg_s'] * 3600, 82.414, places=3)
        self.assertAlmostEqual(result['balances'][0]['mass_residual'], 0, places=12)

    def test_object_lookup_tolerates_other_names(self):
        from separator import find_object_id
        objs = [{'name': 'CS-1 - Extractor liquido-liquido', 'id': 'a', 'type': 'ComponentSeparator'}, {'name': 'M-1', 'id': 'b', 'type': 'Mixer'}]
        self.assertEqual(find_object_id(objs, 'CS-1 · Extractor líquido–líquido', 1), 'a')
        self.assertEqual(find_object_id([{'name': 'otro', 'id': 'z', 'type': 'ComponentSeparator'}], 'CS-1', 1), 'z')
        with self.assertRaisesRegex(SeparatorError, 'Objetos informados'): find_object_id([{'name': 'x', 'id': 'q'}], 'CS-1', 1)

    def test_engine_names_use_only_console_characters(self):
        from server import engine_safe
        self.assertEqual(engine_safe('F2 · 1-hexanol (ṁ_C) líquido–líquido'), 'F2 · 1-hexanol (m_C) líquido-líquido')
        self.assertEqual(engine_safe('Ácido acético · Alimentación'), 'Ácido acético · Alimentación')
        self.assertEqual(engine_safe('x→y'), 'x_y')

    def test_engine_that_ignores_the_spec_is_reported(self):
        feed, bad = stream(FEED), stream({'Water': 82, 'Acetic acid': 18, '1-hexanol': 14.33})
        with self.assertRaisesRegex(SeparatorError, 'no respetó'):
            summary(graph()['nodes'][1], feed, bad, bad, COMPOUNDS)


if __name__ == '__main__': unittest.main()
