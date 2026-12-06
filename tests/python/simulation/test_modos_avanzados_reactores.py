"""Modos térmicos 0.61 de los reactores (sin motor)."""
import copy, json, unittest
from pathlib import Path
from server import simulate, validate_graph, InputError
from tests.python.simulation.test_modos_avanzados_servicios import CapturingMCP

ROOT = Path(__file__).resolve().parents[3]
CATALOG = {"compounds": ["Water", "Ethanol", "Methane", "Oxygen", "Carbon dioxide", "Hydrogen", "Nitrogen", "Ammonia"], "models": ["Steam Tables (IAPWS-IF97)", "Peng-Robinson (PR)", "Raoult's Law"]}


def reactor_graph(example, **extra):
    g = json.loads((ROOT / f"site/examples/{example}.json").read_text(encoding="utf-8"))
    for n in g["nodes"]:
        if n["type"].endswith("Reactor"): n.update(extra)
    return g


def reactor_props(g):
    e = CapturingMCP(); e.get_catalog = lambda: {"compounds": g["compounds"], "models": [g["model"]], "engine": "t"}
    try: simulate(e, g)
    except RuntimeError: pass
    return next(kw["properties"] for t, kw in e.calls if t == "dwsim_unitop_set" and "ReactionSetID" in kw["properties"])


class ReactorModes(unittest.TestCase):
    def test_defaults_keep_outlet_temperature(self):
        p = reactor_props(reactor_graph("ConversionReactor"))
        self.assertEqual((p["ReactorOperationMode"], "DeltaP" in p), ("OutletTemperature", False))

    def test_modes_and_pressure_drop(self):
        self.assertEqual(reactor_props(reactor_graph("ConversionReactor", thermal_mode="adiabatic"))["ReactorOperationMode"], "Adiabatic")
        p = reactor_props(reactor_graph("EquilibriumReactor", thermal_mode="isothermal", pressure_drop_kPa=20))
        self.assertEqual((p["ReactorOperationMode"], p["DeltaP"]), ("Isothermic", 20000))

    def test_validation(self):
        cat = {"compounds": CATALOG["compounds"], "models": CATALOG["models"]}
        for extra in ({"thermal_mode": "x"}, {"pressure_drop_kPa": -1}):
            with self.subTest(extra=extra), self.assertRaises(InputError):
                validate_graph(reactor_graph("ConversionReactor", **extra), cat)
        with self.assertRaises(InputError):
            validate_graph(reactor_graph("EquilibriumReactor", thermal_mode="adiabatic"), cat)
        g = reactor_graph("ConversionReactor", thermal_mode="adiabatic")
        for n in g["nodes"]: n.pop("outlet_C", None)
        validate_graph(g, cat)


if __name__ == "__main__":
    unittest.main()
