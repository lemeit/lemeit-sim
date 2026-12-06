"""Modos avanzados 0.60: bomba, compresor, expansor e intercambiador (sin motor)."""
import unittest
from server import simulate, validate_graph, InputError
from tests.python.simulation.test_modos_avanzados_servicios import CapturingMCP, CATALOG, graph_with


def hx_graph(extra):
    nodes = [{"id": "h", "type": "MaterialStream", "name": "H", "temperature_C": 90, "pressure_kPa": 300, "mass_flow": 1, "composition": {"Water": 1}},
             {"id": "c", "type": "MaterialStream", "name": "C", "temperature_C": 20, "pressure_kPa": 300, "mass_flow": 1, "composition": {"Water": 1}},
             dict({"type": "HeatExchanger", "heat_duty_kW": 40}, id="u", name="U", **extra),
             {"id": "ho", "type": "MaterialStream", "name": "HO"}, {"id": "co", "type": "MaterialStream", "name": "CO"}]
    edges = [{"from": "h", "to": "u", "toIndex": 0}, {"from": "c", "to": "u", "toIndex": 1},
             {"from": "u", "to": "ho", "fromIndex": 0}, {"from": "u", "to": "co", "fromIndex": 1}]
    return {"title": "t", "compounds": ["Water"], "model": "Steam Tables (IAPWS-IF97)", "nodes": nodes, "edges": edges}


def props_of(graph):
    e = CapturingMCP()
    with unittest.TestCase().assertRaisesRegex(RuntimeError, "FIN_DE_CAPTURA"):
        simulate(e, graph)
    return {kw["name"]: kw["properties"] for t, kw in e.calls if t == "dwsim_unitop_set"}["U"]


def machine(kind, **extra):
    return props_of(graph_with(dict({"type": kind, "outlet_pressure_kPa": 300, "efficiency_pct": 75}, **extra)))


class MachineModes(unittest.TestCase):
    def test_pump(self):
        self.assertEqual(machine("Pump")["PROP_PU_5"], 3)
        self.assertEqual(machine("Pump", calc_mode="delta_p", delta_p_kPa=200), {"CalcMode": "Delta_P", "DeltaP": 200000, "Efficiency": 75})
        self.assertEqual(machine("Pump", calc_mode="power", power_kW=1), {"CalcMode": "Power", "DeltaQ": 1, "Efficiency": 75})

    def test_compressor(self):
        self.assertEqual(machine("Compressor"), {"ProcessPath": "Adiabatic", "AdiabaticEfficiency": 75, "CalcMode": "OutletPressure", "POut": 300000})
        self.assertEqual(machine("Compressor", calc_mode="pressure_ratio", pressure_ratio=3)["PressureRatio"], 3)
        self.assertEqual(machine("Compressor", calc_mode="power", power_kW=50)["CalcMode"], "PowerRequired")
        poly = machine("Compressor", process_path="polytropic")
        self.assertEqual((poly["ProcessPath"], poly["PolytropicEfficiency"], "AdiabaticEfficiency" in poly), ("Polytropic", 75, False))

    def test_expander_ignores_polytropic_and_uses_power_generated(self):
        self.assertEqual(machine("Expander", calc_mode="power", power_kW=50)["CalcMode"], "PowerGenerated")
        self.assertEqual(machine("Expander", process_path="polytropic")["ProcessPath"], "Adiabatic")
        self.assertEqual(machine("Expander", calc_mode="delta_p", delta_p_kPa=400)["DeltaP"], 400000)

    def test_validation(self):
        for kind, extra in (("Pump", {"calc_mode": "pressure_ratio", "pressure_ratio": 2}), ("Pump", {"calc_mode": "power"}),
                            ("Compressor", {"calc_mode": "pressure_ratio", "pressure_ratio": 1}), ("Compressor", {"process_path": "otro"}),
                            ("Expander", {"calc_mode": "delta_p"})):
            with self.subTest(kind=kind, extra=extra), self.assertRaises(InputError):
                validate_graph(graph_with(dict({"type": kind, "outlet_pressure_kPa": 300, "efficiency_pct": 75}, **extra)), CATALOG)
        validate_graph(graph_with({"type": "Pump", "outlet_pressure_kPa": 300, "efficiency_pct": 75}), CATALOG)


class HeatExchangerModes(unittest.TestCase):
    def test_modes(self):
        self.assertEqual(props_of(hx_graph({})), {"CalculationMode": "CalcBothTemp", "HeatDuty": 40})
        self.assertEqual(props_of(hx_graph({"calc_mode": "cold_out", "cold_out_C": 50})), {"CalculationMode": "CalcTempHotOut", "ColdSideOutletTemperature": 323.15})
        self.assertEqual(props_of(hx_graph({"calc_mode": "hot_out", "hot_out_C": 50})), {"CalculationMode": "CalcTempColdOut", "HotSideOutletTemperature": 323.15})
        self.assertEqual(props_of(hx_graph({"calc_mode": "ua", "area_m2": 2, "u_W_m2K": 500, "flow_dir": "co", "hot_dp_kPa": 20, "cold_dp_kPa": 10})),
                         {"CalculationMode": "CalcBothTemp_UA", "Area": 2, "OverallCoefficient": 500, "FlowDir": "CoCurrent", "HotSidePressureDrop": 20000, "ColdSidePressureDrop": 10000})

    def test_validation(self):
        for extra in ({"calc_mode": "hot_out"}, {"calc_mode": "ua", "area_m2": 2}, {"calc_mode": "x"}, {"flow_dir": "x"}, {"hot_dp_kPa": -1}):
            with self.subTest(extra=extra), self.assertRaises(InputError):
                validate_graph(hx_graph(extra), CATALOG)
        validate_graph(hx_graph({}), CATALOG)


if __name__ == "__main__":
    unittest.main()
