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
        with self.assertRaisesRegex(ColumnError, "una columna"): patch_xml(XML, {"other": {}})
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

    def test_reload_uses_shared_exchange_dir_readable_by_engine(self):
        import os, stat, tempfile
        seen = {}
        def load(path):
            seen["path"] = path
            seen["dir_mode"] = stat.S_IMODE(os.stat(os.path.dirname(path)).st_mode)
            seen["file_mode"] = stat.S_IMODE(os.stat(path).st_mode)
            return "new"
        with tempfile.TemporaryDirectory() as shared:
            reload_with_patches(lambda tool, **kw: {"xml": XML}, lambda: None, load, {"col-1": column_values(column())}, exchange_dir=shared)
            self.assertTrue(seen["path"].startswith(shared + os.sep))
            self.assertEqual(seen["dir_mode"], 0o755)
            self.assertEqual(seen["file_mode"], 0o644)
            self.assertEqual(os.listdir(shared), [])

    def test_summary_reads_engine_properties(self):
        unit = {"properties": {k: {"value": str(v)} for k, v in {"Minimum Reflux Ratio": 1.15, "Minimum Stages": 9.5, "Actual Stages": 16, "Optimal Feed Stage": 8,
                                                                 "Condenser Duty": 535, "Reboiler Duty": 565}.items()}}
        self.assertEqual(read_summary(unit)["stages"], 16.0)
        with self.assertRaisesRegex(ColumnError, "reboiler"): read_summary({"properties": {k: v for k, v in unit["properties"].items() if k != "Reboiler Duty"}})


if __name__ == "__main__":
    unittest.main()


from column import CONDENSER_SPECS, is_rigorous, read_rigorous, rigorous_patch, validate_rigorous
import xml.etree.ElementTree as ET


def rigorous(**kw):
    node = {"id": "c", "type": "RigorousColumn", "name": "Columna", "stages": 20, "feed_stage": 10, "condenser_spec": "reflux_ratio", "condenser_value": 2,
            "reboiler_spec": "bottoms_mol_s", "reboiler_value": 5.8737, "condenser_pressure_kPa": 101.325, "reboiler_pressure_kPa": 101.325}
    node.update(kw)
    return node


def rigorous_graph(**kw):
    g = graph(); g["nodes"][1] = rigorous(**kw); return g


def stage(name):
    return f"<Stage><Name>{name}</Name><ID>id-{name}</ID><P>101325</P><Efficiency>1</Efficiency></Stage>"


RIGOROUS_XML = ("<Root><SimulationObject><Name>col-1</Name><Type>DWSIM.UnitOperations.UnitOperations.DistillationColumn</Type><NumberOfStages>12</NumberOfStages>"
                "<CondenserType>Total_Condenser</CondenserType><ColumnPressureDrop>0</ColumnPressureDrop><TotalCondenserSubcoolingDeltaT>0</TotalCondenserSubcoolingDeltaT><VaporFlowRate>0</VaporFlowRate><Stages>" + stage("Stage1 (Condenser)") + stage("Stage2") + stage("Stage3") + stage("Stage12 (Reboiler)") + "</Stages>"
                "<MaterialStreams /><EnergyStreams /><Specs><Spec ID=\"C\"><SpecUnit /><SpecValue>5</SpecValue><SType>Stream_Ratio</SType></Spec>"
                "<Spec ID=\"R\"><SpecUnit>mol/s</SpecUnit><SpecValue>0</SpecValue><SType>Product_Molar_Flow_Rate</SType></Spec></Specs></SimulationObject></Root>")
IDS = {"feed": "F-id", "distillate": "D-id", "bottoms": "B-id", "vapor": "V-id", "condenser": "QC-id", "reboiler": "QR-id"}


class RigorousTests(unittest.TestCase):
    def test_valid_graph_passes(self):
        self.assertIn("c", validate_graph(rigorous_graph(), CATALOG))

    def test_stage_limits_and_feed_stage(self):
        for kw, text in [({"stages": 3}, "etapas"), ({"stages": 20.5}, "etapas"), ({"feed_stage": 1}, "alimentación"), ({"feed_stage": 20}, "alimentación"), ({"feed_stage": 4.5}, "alimentación")]:
            with self.assertRaisesRegex(InputError, text): validate_graph(rigorous_graph(**kw), CATALOG)

    def test_specifications(self):
        for kw in ({"condenser_spec": "otra"}, {"reboiler_spec": ""}, {"condenser_value": 0}, {"reboiler_value": -1}):
            with self.assertRaises(InputError): validate_graph(rigorous_graph(**kw), CATALOG)
        with self.assertRaisesRegex(InputError, "suman la alimentación"): validate_graph(rigorous_graph(condenser_spec="distillate_mol_s", condenser_value=5), CATALOG)
        validate_graph(rigorous_graph(reboiler_spec="reboiler_duty_kW", reboiler_value=565), CATALOG)
        validate_graph(rigorous_graph(condenser_spec="distillate_mol_s", condenser_value=5, reboiler_spec="reboiler_duty_kW", reboiler_value=565), CATALOG)

    def test_pressures(self):
        with self.assertRaisesRegex(InputError, "menor"): validate_graph(rigorous_graph(condenser_pressure_kPa=200, reboiler_pressure_kPa=100), CATALOG)

    def test_needs_one_feed_and_two_products(self):
        g = rigorous_graph(); g["edges"].pop()
        with self.assertRaisesRegex(InputError, "destilado"): validate_graph(g, CATALOG)

    def test_efficiency_subcooling_and_partial_condenser(self):
        def build(**kw):
            root = ET.fromstring(patch_xml(RIGOROUS_XML, {"col-1": rigorous_patch(rigorous(stages=6, feed_stage=3, **kw), IDS)}))
            return root.find("SimulationObject")
        total = build(efficiency=0.7, subcooling_C=8)
        self.assertEqual([float(s.findtext("Efficiency")) for s in total.find("Stages")], [1.0, 0.7, 0.7, 0.7, 0.7, 1.0])
        self.assertEqual(float(total.findtext("TotalCondenserSubcoolingDeltaT")), 8.0)
        self.assertEqual(total.findtext("CondenserType"), "Total_Condenser")
        self.assertEqual({i.get("ID") for i in total.find("MaterialStreams")}, {"F-id", "D-id", "B-id"})
        partial = build(condenser_type="partial", vapor_flow_mol_s=1.5, subcooling_C=8)
        self.assertEqual(partial.findtext("CondenserType"), "Partial_Condenser")
        self.assertEqual(float(partial.findtext("VaporFlowRate")), 1.5)
        self.assertEqual(float(partial.findtext("TotalCondenserSubcoolingDeltaT")), 0.0)
        material = {i.get("ID"): i for i in partial.find("MaterialStreams")}
        self.assertEqual(material["V-id"].findtext("StreamBehavior"), "OverheadVapor")
        self.assertEqual(material["D-id"].findtext("StreamBehavior"), "Distillate")

    def test_partial_condenser_needs_vapor_output_and_valid_fields(self):
        with self.assertRaisesRegex(InputError, "salida 3"): validate_graph(rigorous_graph(condenser_type="partial", vapor_flow_mol_s=1), CATALOG)
        g = rigorous_graph(condenser_type="partial", vapor_flow_mol_s=1)
        g["nodes"].append({"id": "v", "type": "MaterialStream", "name": "V"}); g["edges"].append({"from": "c", "to": "v", "fromIndex": 2})
        validate_graph(g, CATALOG)
        for kw in ({"efficiency": 0}, {"efficiency": 1.5}, {"subcooling_C": -1}, {"condenser_type": "otro"}):
            with self.assertRaises(InputError): validate_graph(rigorous_graph(**kw), CATALOG)

    def test_patch_builds_stages_streams_and_specs(self):
        root = ET.fromstring(patch_xml(RIGOROUS_XML, {"col-1": rigorous_patch(rigorous(stages=6, feed_stage=3, condenser_pressure_kPa=100, reboiler_pressure_kPa=120), IDS)}))
        element = root.find("SimulationObject")
        stages = element.find("Stages").findall("Stage")
        self.assertEqual([s.findtext("Name") for s in stages], ["Stage1 (Condenser)", "Stage2", "Stage3", "Stage4", "Stage5", "Stage6 (Reboiler)"])
        self.assertEqual(len({s.findtext("ID") for s in stages}), 6)
        self.assertEqual(element.findtext("NumberOfStages"), "6")
        self.assertEqual(float(element.findtext("ColumnPressureDrop")), 20000.0)
        self.assertEqual([round(float(s.findtext("P"))) for s in stages], [100000, 104000, 108000, 112000, 116000, 120000])
        material = {i.get("ID"): i for i in element.find("MaterialStreams")}
        self.assertEqual(set(material), {"F-id", "D-id", "B-id"})
        self.assertEqual(material["F-id"].findtext("AssociatedStage"), stages[2].findtext("ID"))
        self.assertEqual(material["F-id"].findtext("StreamBehavior"), "Feed")
        self.assertEqual(material["B-id"].findtext("AssociatedStage"), stages[-1].findtext("ID"))
        self.assertEqual({i.get("ID") for i in element.find("EnergyStreams")}, {"QC-id", "QR-id"})
        specs = {s.get("ID"): s for s in element.find("Specs")}
        self.assertEqual((specs["C"].findtext("SType"), specs["C"].findtext("SpecValue")), ("Stream_Ratio", "2.0"))
        self.assertEqual((specs["R"].findtext("SType"), specs["R"].findtext("SpecUnit")), ("Product_Molar_Flow_Rate", "mol/s"))

    def test_read_results_uses_absolute_duties_and_profile(self):
        props = {"Condenser Duty": {"value": "541.8"}, "Reboiler Duty": {"value": "-568.4"}}
        props.update({f"Stage_Temperature_{i}": {"value": str(80 + i)} for i in range(1, 5)})
        summary = read_rigorous({"properties": props}, 4)
        self.assertEqual((summary["condenser_duty_kW"], summary["reboiler_duty_kW"]), (541.8, 568.4))
        self.assertEqual(summary["stage_temperatures_C"], [81.0, 82.0, 83.0, 84.0])
        with self.assertRaisesRegex(ColumnError, "etapa 5"): read_rigorous({"properties": props}, 5)
