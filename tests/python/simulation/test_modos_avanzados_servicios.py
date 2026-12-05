"""Modos avanzados 0.59: asignación de propiedades a MCP y validación (sin motor)."""
import json
import unittest
from server import simulate, validate_graph, InputError

CATALOG = {"compounds": ["Water"], "models": ["Steam Tables (IAPWS-IF97)"]}


class CapturingMCP:
    def __init__(self):
        self.calls = []
    def get_catalog(self):
        return CATALOG
    def call(self, tool, **kw):
        self.calls.append((tool, kw))
        if tool == "dwsim_flowsheet_create":
            return {"flowsheet_id": "test"}
        if tool == "dwsim_solve_run":
            raise RuntimeError("FIN_DE_CAPTURA")
        return {}


def graph_with(node):
    kind = node["type"]
    outs = 2 if kind == "Splitter" else 1
    nodes = [{"id": "f", "type": "MaterialStream", "name": "F", "temperature_C": 25, "pressure_kPa": 300, "mass_flow": 1, "composition": {"Water": 1}}, dict(node, id="u", name="U")]
    edges = [{"from": "f", "to": "u"}]
    for i in range(outs):
        nodes.append({"id": f"o{i}", "type": "MaterialStream", "name": f"O{i}"})
        edges.append({"from": "u", "to": f"o{i}", "fromIndex": i})
    return {"title": "t", "compounds": ["Water"], "model": "Steam Tables (IAPWS-IF97)", "nodes": nodes, "edges": edges}


def props_for(node):
    e = CapturingMCP()
    with __import__("unittest").TestCase().assertRaisesRegex(RuntimeError, "FIN_DE_CAPTURA"):
        simulate(e, graph_with(node))
    return {kw["name"]: kw["properties"] for t, kw in e.calls if t == "dwsim_unitop_set"}["U"]


class ModesTests(unittest.TestCase):
    def test_heater_modes(self):
        self.assertEqual(props_for({"type": "Heater", "outlet_C": 70}), {"CalcMode": "OutletTemperature", "OutletTemperature": 343.15})
        self.assertEqual(props_for({"type": "Heater", "calc_mode": "duty", "duty_kW": 100}), {"CalcMode": "HeatAdded", "DeltaQ": 100})
        self.assertEqual(props_for({"type": "Heater", "calc_mode": "delta_t", "delta_t_K": 20}), {"CalcMode": "TemperatureChange", "DeltaT": 20})
        self.assertEqual(props_for({"type": "Heater", "calc_mode": "vapor_fraction", "outlet_vf": .5, "pressure_drop_kPa": 10}),
                         {"CalcMode": "OutletVaporFraction", "OutletVaporFraction": .5, "DeltaP": 10000})

    def test_cooler_modes(self):
        self.assertEqual(props_for({"type": "Cooler", "calc_mode": "duty", "duty_kW": 50}), {"CalcMode": "HeatRemoved", "DeltaQ": 50})
        self.assertEqual(props_for({"type": "Cooler", "calc_mode": "delta_t", "delta_t_K": 15}), {"CalcMode": "TemperatureChange", "DeltaT": -15})

    def test_valve_modes(self):
        self.assertEqual(props_for({"type": "Valve", "outlet_pressure_kPa": 200}), {"CalcMode": "OutletPressure", "PROP_VA_2": 2})
        self.assertEqual(props_for({"type": "Valve", "calc_mode": "delta_p", "delta_p_kPa": 100}), {"CalcMode": "DeltaP", "DeltaP": 100000})
        self.assertEqual(props_for({"type": "Valve", "calc_mode": "kv", "kv": 50, "opening_pct": 100}), {"CalcMode": "Kv_Liquid", "Kv": 50, "OpeningPct": 100})

    def test_splitter_modes(self):
        self.assertEqual(props_for({"type": "Splitter", "split": .3}), {"OperationMode": "SplitRatios", "SR1": .3})
        self.assertEqual(props_for({"type": "Splitter", "split_mode": "mass_flow", "outlet1_mass_kg_s": .25}), {"OperationMode": "StreamMassFlowSpec", "StreamFlowSpec": .25})
        self.assertEqual(props_for({"type": "Splitter", "split_mode": "molar_flow", "outlet1_mol_s": 5}), {"OperationMode": "StreamMoleFlowSpec", "StreamFlowSpec": 5})

    def test_mixer_pressure(self):
        g = graph_with({"type": "Mixer"})
        self.assertEqual(g["nodes"][1]["type"], "Mixer")
        e = CapturingMCP()
        g["nodes"][1]["pressure_mode"] = "maximum"
        with self.assertRaisesRegex(RuntimeError, "FIN_DE_CAPTURA"):
            simulate(e, g)
        sets = {kw["name"]: kw["properties"] for t, kw in e.calls if t == "dwsim_unitop_set"}
        self.assertEqual(sets["U"], {"PressureCalculation": "Maximum"})


class ValidationTests(unittest.TestCase):
    def bad(self, node):
        with self.assertRaises(InputError):
            validate_graph(graph_with(node), CATALOG)

    def test_rejects_incomplete_or_invalid_modes(self):
        self.bad({"type": "Heater", "calc_mode": "duty"})
        self.bad({"type": "Heater", "calc_mode": "otro", "outlet_C": 50})
        self.bad({"type": "Cooler", "calc_mode": "vapor_fraction", "outlet_vf": 1.5})
        self.bad({"type": "Valve", "calc_mode": "kv", "kv": 10})
        self.bad({"type": "Valve", "calc_mode": "delta_p"})
        self.bad({"type": "Splitter", "split_mode": "mass_flow"})
        self.bad({"type": "Heater", "outlet_C": 50, "pressure_drop_kPa": -1})

    def test_defaults_still_valid(self):
        validate_graph(graph_with({"type": "Heater", "outlet_C": 50}), CATALOG)
        validate_graph(graph_with({"type": "Valve", "outlet_pressure_kPa": 100}), CATALOG)
        validate_graph(graph_with({"type": "Splitter", "split": .5}), CATALOG)


if __name__ == "__main__":
    unittest.main()
