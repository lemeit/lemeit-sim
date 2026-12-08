"""Columna shortcut (0.63): validación y ajuste del XML del flowsheet (sin motor)."""
import unittest
from column import ColumnError, column_values, patch_xml, read_summary, reload_with_patches, validate_shortcut
from server import InputError, validate_graph

CATALOG = {"compounds": ["Benzene", "Toluene"], "models": ["Peng-Robinson (PR)"]}
XML = """<Root><SimulationObject><Name>col-1</Name><Type>DWSIM.UnitOperations.UnitOperations.ShortcutColumn</Type>
<m_lightkey></m_lightkey><m_heavykey></m_heavykey><m_lightkeymolarfrac>0.01</m_lightkeymolarfrac><m_heavykeymolarfrac>0.01</m_heavykeymolarfrac>
<m_refluxratio>1.5</m_refluxratio><m_boilerpressure>101325</m_boilerpressure><m_condenserpressure>101325</m_condenserpressure><condtype>TotalCond</condtype></SimulationObject>
<SimulationObject><Name>other</Name><Type>DWSIM.Thermodynamics.Streams.MaterialStream</Type></SimulationObject></Root>"""


def column(**kw):
    node = {"id": "c", "type": "ShortcutColumn", "name": "Columna", "light_key": "Benzene", "heavy_key": "Toluene", "lk_in_bottoms": 0.01,
            "hk_in_distillate": 0.01, "reflux_ratio": 2, "condenser_pressure_kPa": 101.325, "reboiler_pressure_kPa": 101.325, "condenser_type": "total"}
    node.update(kw)
    return node


def graph(**kw):
    return {"title": "t", "compounds": ["Benzene", "Toluene"], "model": "Peng-Robinson (PR)", "nodes": [
        {"id": "f", "type": "MaterialStream", "name": "F", "temperature_C": 80, "pressure_kPa": 101.325, "mass_flow": 1, "composition": {"Benzene": 0.5, "Toluene": 0.5}},
        column(**kw), {"id": "d", "type": "MaterialStream", "name": "D"}, {"id": "b", "type": "MaterialStream", "name": "B"}],
        "edges": [{"from": "f", "to": "c"}, {"from": "c", "to": "d", "fromIndex": 0}, {"from": "c", "to": "b", "fromIndex": 1}]}


class ColumnTests(unittest.TestCase):
    def test_valid_graph_passes(self):
        self.assertIn("c", validate_graph(graph(), CATALOG))

    def test_keys_must_be_distinct_process_compounds(self):
        for kw, text in [({"light_key": "Water"}, "ligero"), ({"heavy_key": ""}, "pesado"), ({"heavy_key": "Benzene"}, "distintos")]:
            with self.assertRaisesRegex(InputError, text): validate_graph(graph(**kw), CATALOG)

    def test_numeric_ranges(self):
        for kw in ({"reflux_ratio": 0}, {"lk_in_bottoms": 0.9}, {"hk_in_distillate": "x"}, {"condenser_pressure_kPa": -1}, {"condenser_type": "otro"}):
            with self.assertRaises(InputError): validate_graph(graph(**kw), CATALOG)

    def test_published_example_is_valid(self):
        import json
        from pathlib import Path
        example = json.loads((Path(__file__).resolve().parents[3] / "site/examples/ShortcutColumn.json").read_text(encoding="utf-8"))
        self.assertEqual(len(validate_graph(example, {"compounds": example["compounds"], "models": [example["model"]]})), 4)

    def test_needs_one_feed_and_two_products(self):
        g = graph(); g["edges"].pop()
        with self.assertRaisesRegex(InputError, "destilado"): validate_graph(g, CATALOG)

    def test_xml_values_use_si_units(self):
        values = column_values(column(condenser_pressure_kPa=200, condenser_type="partial"))
        self.assertEqual(values["m_condenserpressure"], "200000.0")
        self.assertEqual(values["condtype"], "PartialCond")
        self.assertEqual(values["m_lightkey"], "Benzene")

    def test_patch_changes_only_the_column(self):
        patched = patch_xml(XML, {"col-1": column_values(column())})
        self.assertIn("<m_lightkey>Benzene</m_lightkey>", patched)
        self.assertIn("<m_refluxratio>2.0</m_refluxratio>", patched)
        self.assertIn("<Name>other</Name>", patched)

    def test_patch_errors(self):
        with self.assertRaisesRegex(ColumnError, "No se encontró"): patch_xml(XML, {"missing": {}})
        with self.assertRaisesRegex(ColumnError, "columna shortcut"): patch_xml(XML, {"other": {}})
        with self.assertRaisesRegex(ColumnError, "m_nada"): patch_xml(XML, {"col-1": {"m_nada": "1"}})

    def test_reload_writes_file_then_closes_old_flowsheet(self):
        events = []
        def call(tool, **kw):
            events.append(tool); return {"xml": XML}
        def load(path):
            with open(path, encoding="utf-8") as handle: text = handle.read()
            events.append("load"); assert "Benzene" in text; return "new"
        self.assertEqual(reload_with_patches(call, lambda: events.append("close"), load, {"col-1": column_values(column())}), "new")
        self.assertEqual(events, ["dwsim_flowsheet_get_xml", "load", "close"])
        with self.assertRaisesRegex(ColumnError, "tamaño"):
            reload_with_patches(lambda tool, **kw: {"xml": "", "truncated": True}, lambda: None, load, {})

    def test_summary_reads_engine_properties(self):
        unit = {"properties": {k: {"value": str(v)} for k, v in {"Minimum Reflux Ratio": 1.15, "Minimum Stages": 9.5, "Actual Stages": 16, "Optimal Feed Stage": 8,
                                                                 "Condenser Duty": 535, "Reboiler Duty": 565}.items()}}
        self.assertEqual(read_summary(unit)["stages"], 16.0)
        with self.assertRaisesRegex(ColumnError, "reboiler"): read_summary({"properties": {k: v for k, v in unit["properties"].items() if k != "Reboiler Duty"}})


if __name__ == "__main__":
    unittest.main()
