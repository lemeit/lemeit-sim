"""Bloque lógico Ajuste (0.62): validación y lazo de secante (sin motor)."""
import unittest
from adjust import AdjustError, solve_adjusts, split_adjusts, validate_adjusts
from server import InputError, validate_graph

CATALOG = {"compounds": ["Water"], "models": ["Steam Tables (IAPWS-IF97)"]}

def mixer_graph(**adjust):
    nodes = [
        {"id": "h", "type": "MaterialStream", "name": "Caliente", "temperature_C": 90, "pressure_kPa": 200, "mass_flow": 1, "composition": {"Water": 1}},
        {"id": "c", "type": "MaterialStream", "name": "Fria", "temperature_C": 20, "pressure_kPa": 200, "mass_flow": 1, "composition": {"Water": 1}},
        {"id": "m", "type": "Mixer", "name": "M"},
        {"id": "o", "type": "MaterialStream", "name": "Mezcla"},
    ]
    block = {"id": "a1", "type": "Adjust", "name": "Ajuste 1", "manipulated_node": "c", "manipulated_field": "mass_flow",
             "controlled_node": "o", "controlled_quantity": "temperature_C", "target": 50, "min": 0.1, "max": 10, "tolerance": 1e-4}
    block.update(adjust)
    edges = [{"from": "h", "to": "m", "toIndex": 0}, {"from": "c", "to": "m", "toIndex": 1}, {"from": "m", "to": "o"}]
    return {"title": "t", "compounds": ["Water"], "model": "Steam Tables (IAPWS-IF97)", "nodes": nodes + [block], "edges": edges}

def fake_solve(opened):
    """Balance de energía de agua con cp constante: T = (mh*Th + mc*Tc) / (mh + mc)."""
    by_id = {n["id"]: n for n in opened["nodes"]}
    mh, mc = by_id["h"]["mass_flow"], by_id["c"]["mass_flow"]
    t = (mh * by_id["h"]["temperature_C"] + mc * by_id["c"]["temperature_C"]) / (mh + mc)
    stream = {"temperature_K": t + 273.15, "pressure_Pa": 200000, "mass_flow_kg_s": mh + mc, "molar_flow_mol_s": 55.5 * (mh + mc),
              "phases": [{"name": "Liquid", "fraction": 1, "compounds": {"Water": {"mass_fraction": 1}}}]}
    return {"streams": {"o": stream}, "equipment": {}, "balances": [{"id": "m", "heat_to_fluid_kW": 0.0}], "elapsed_s": 0.01}

class AdjustTests(unittest.TestCase):
    def test_split_keeps_original(self):
        graph = mixer_graph()
        plain, blocks = split_adjusts(graph)
        self.assertEqual(len(blocks), 1)
        self.assertEqual(len(plain["nodes"]), 4)
        self.assertEqual(len(graph["nodes"]), 5)

    def test_secant_converges(self):
        result = solve_adjusts(mixer_graph(), fake_solve)
        report = result["adjusts"][0]
        self.assertTrue(report["converged"])
        # 1 kg/s a 90 °C con m a 20 °C para llegar a 50 °C: m = 40/30
        self.assertAlmostEqual(report["manipulated"]["value"], 4 / 3, places=3)
        self.assertLess(report["iterations"], 10)
        self.assertAlmostEqual(report["controlled"]["value"], 50, delta=1e-3)
        self.assertEqual(report["manipulated"]["start"], 1)

    def test_target_outside_limits(self):
        with self.assertRaisesRegex(AdjustError, "no se alcanza dentro de los límites"):
            solve_adjusts(mixer_graph(target=89, max=2), fake_solve)

    def test_not_converging_reports_iterations(self):
        with self.assertRaisesRegex(AdjustError, "no convergió"):
            solve_adjusts(mixer_graph(tolerance=1e-9, max_iterations=3), fake_solve)

    def test_validation_rejects_bad_references(self):
        for change, message in (
            ({"manipulated_node": "zz"}, "cuya variable se ajusta"),
            ({"controlled_node": "zz"}, "cuya variable se controla"),
            ({"manipulated_node": "o", "manipulated_field": "mass_flow"}, "no usa"),
            ({"manipulated_field": "temperature_C", "manipulated_node": "m"}, "no usa"),
            ({"controlled_quantity": "mass_fraction:Ethanol"}, "no corresponde"),
            ({"min": 5, "max": 1}, "mínimo debe ser menor"),
            ({"tolerance": 0}, "tolerancia"),
            ({"max_iterations": 99}, "iteraciones"),
        ):
            with self.subTest(change):
                graph = mixer_graph(**change)
                plain, blocks = split_adjusts(graph)
                with self.assertRaisesRegex(AdjustError, message):
                    validate_adjusts(plain, blocks)

    def test_inactive_heater_field_is_rejected(self):
        graph = mixer_graph()
        graph["nodes"].insert(3, {"id": "k", "type": "Heater", "name": "K", "calc_mode": "duty", "duty_kW": 10})
        graph["nodes"][-1].update(manipulated_node="k", manipulated_field="outlet_C")
        plain, blocks = split_adjusts(graph)
        with self.assertRaisesRegex(AdjustError, "Calor"):
            validate_adjusts(plain, blocks)

    def test_same_variable_twice(self):
        graph = mixer_graph()
        graph["nodes"].append(dict(graph["nodes"][-1], id="a2", name="Ajuste 2"))
        plain, blocks = split_adjusts(graph)
        with self.assertRaisesRegex(AdjustError, "misma variable"):
            validate_adjusts(plain, blocks)

    def test_validate_graph_accepts_blocks_and_names_must_be_unique(self):
        by_id = validate_graph(mixer_graph(), CATALOG)
        self.assertIn("m", by_id)
        with self.assertRaisesRegex(InputError, "nombres únicos|nombre"):
            validate_graph(mixer_graph(name="Mezcla"), CATALOG)

    def test_two_independent_adjusts(self):
        graph = mixer_graph()
        graph["nodes"].append({"id": "a2", "type": "Adjust", "name": "Ajuste 2", "manipulated_node": "h", "manipulated_field": "temperature_C",
                               "controlled_node": "o", "controlled_quantity": "mass_flow_kg_s", "target": 2.0, "min": 0, "max": 100})
        # La segunda no puede modificar la masa con la temperatura: debe informar que no responde.
        with self.assertRaisesRegex(AdjustError, "no responde"):
            solve_adjusts(graph, fake_solve)

class SpecTests(unittest.TestCase):
    def spec_graph(self, **extra):
        graph = mixer_graph(type="Spec", name="Especificación 1", slope=0.02, intercept=0, min=0.05, max=10, tolerance=1e-8)
        graph["nodes"][-1].pop("target")
        graph["nodes"][-1].update(extra)
        return graph

    def test_dependent_variable_follows_linear_relation(self):
        result = solve_adjusts(self.spec_graph(), fake_solve)
        report = result["adjusts"][0]
        self.assertEqual(report["kind"], "spec")
        t = result["streams"]["o"]["temperature_K"] - 273.15
        self.assertAlmostEqual(t, (-0.6 + 7.56 ** 0.5) / 0.04, places=5)
        self.assertAlmostEqual(report["manipulated"]["value"], 0.02 * t, places=6)
        self.assertEqual(report["relation"], {"slope": 0.02, "intercept": 0.0})

    def test_spec_requires_slope_and_intercept(self):
        plain, blocks = split_adjusts(self.spec_graph(slope=None))
        with self.assertRaisesRegex(AdjustError, "pendiente"):
            validate_adjusts(plain, blocks)
        plain, blocks = split_adjusts(self.spec_graph(intercept="x"))
        with self.assertRaisesRegex(AdjustError, "ordenada"):
            validate_adjusts(plain, blocks)

    def test_spec_does_not_need_target_and_graph_validates(self):
        graph = self.spec_graph()
        plain, blocks = split_adjusts(graph)
        validate_adjusts(plain, blocks)
        self.assertEqual(len(plain["nodes"]), 4)

    def test_two_blocks_cannot_drive_same_variable(self):
        graph = self.spec_graph()
        twin = dict(graph["nodes"][-1], id="a2", name="Ajuste 2", type="Adjust", target=50)
        graph["nodes"].append(twin)
        plain, blocks = split_adjusts(graph)
        with self.assertRaisesRegex(AdjustError, "misma variable"):
            validate_adjusts(plain, blocks)

if __name__ == "__main__":
    unittest.main()
