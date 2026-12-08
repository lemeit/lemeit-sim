"""Reactores cinéticos CSTR y PFR (0.64): validación y parches del XML (sin motor)."""
import math
import unittest
import xml.etree.ElementTree as ET
from reactor import ReactorError, apply_patches, read_kinetic, reaction_patch, reactor_patch, validate_kinetic, volume_m3
from server import InputError, validate_graph

COMPOUNDS = ["Water", "Ethanol", "Acetic acid", "Ethyl acetate"]
CATALOG = {"compounds": COMPOUNDS, "models": ["NRTL"]}
STOICH = {"Ethyl acetate": -1, "Water": -1, "Ethanol": 1, "Acetic acid": 1}
XML = """<Root><Reactions><Reaction><ID>r-reaction</ID><ReactionType>Conversion</ReactionType><ReactionBasis>Fugacity</ReactionBasis><ConcUnit></ConcUnit><VelUnit></VelUnit>
<ReactionKinetics>Expression</ReactionKinetics><ReactionKinFwdType>Arrhenius</ReactionKinFwdType><ReactionKinRevType>Arrhenius</ReactionKinRevType>
<A_Forward>0</A_Forward><E_Forward>0</E_Forward><E_Forward_Unit>J/mol</E_Forward_Unit><A_Reverse>0</A_Reverse><E_Reverse>0</E_Reverse><Tmin>0</Tmin><Tmax>2000</Tmax>
<Compounds><Compound Name="Ethyl acetate" StoichCoeff="-1" DirectOrder="0" ReverseOrder="0"/><Compound Name="Water" StoichCoeff="-1" DirectOrder="0" ReverseOrder="0"/></Compounds></Reaction></Reactions>
<SimulationObject><Name>obj-1</Name><Volume>1</Volume><ReactorSizingType>Volume</ReactorSizingType><Length>1</Length><Diameter>0.1</Diameter><NumberOfTubes>1</NumberOfTubes></SimulationObject></Root>"""


def reactor(kind="CSTR", **kw):
    node = {"id": "r", "type": kind, "name": "R-101", "stoichiometry": STOICH, "base_compound": "Ethyl acetate", "phase": "Liquid",
            "orders": {"Ethyl acetate": 1, "Water": 0}, "A": 1e-3, "Ea_kJ_mol": 50, "thermal_mode": "isothermal", "outlet_C": 50}
    node.update({"volume_m3": 1} if kind == "CSTR" else {"length_m": 5, "diameter_m": 0.5, "tubes": 2})
    node.update(kw)
    return node


def graph(**kw):
    return {"title": "t", "compounds": COMPOUNDS, "model": "NRTL", "nodes": [
        {"id": "f", "type": "MaterialStream", "name": "F", "temperature_C": 50, "pressure_kPa": 101.325, "mass_flow": 1,
         "composition": {"Water": 0.9, "Ethyl acetate": 0.1, "Ethanol": 0, "Acetic acid": 0}}, reactor(**kw), {"id": "p", "type": "MaterialStream", "name": "P"}],
        "edges": [{"from": "f", "to": "r"}, {"from": "r", "to": "p"}]}


class KineticReactorTests(unittest.TestCase):
    def test_valid_graphs(self):
        validate_graph(graph(), CATALOG)
        validate_graph(graph(kind="PFR"), CATALOG)

    def test_rejects_bad_data(self):
        for change in ({"A": 0}, {"A": "x"}, {"Ea_kJ_mol": -1}, {"orders": {"Water": 0, "Ethyl acetate": 0}}, {"orders": {"Foo": 1}}, {"orders": {"Ethyl acetate": 9}},
                       {"volume_m3": 0}, {"phase": "Vapor"}, {"base_compound": "Ethanol"}):
            with self.assertRaises(InputError, msg=str(change)): validate_graph(graph(**change), CATALOG)
        for change in ({"length_m": 0}, {"diameter_m": 0}, {"tubes": 0}, {"tubes": 1.5}):
            with self.assertRaises(InputError, msg=str(change)): validate_graph(graph(kind="PFR", **change), CATALOG)

    def test_requires_one_inlet_and_outlet(self):
        g = graph(); g["nodes"].append({"id": "q", "type": "MaterialStream", "name": "Q"}); g["edges"].append({"from": "r", "to": "q"})
        with self.assertRaises(InputError): validate_graph(g, CATALOG)

    def test_volume(self):
        self.assertEqual(volume_m3(reactor()), 1.0)
        self.assertAlmostEqual(volume_m3(reactor("PFR")), math.pi / 4 * 0.25 * 5 * 2)

    def test_patch_reaction_and_reactor(self):
        node = reactor("PFR")
        out = ET.fromstring(apply_patches(XML, {"reaction:r-reaction": reaction_patch(node), "obj-1": reactor_patch(node)}))
        reaction = out.find("./Reactions/Reaction")
        self.assertEqual(reaction.findtext("ReactionType"), "Kinetic")
        self.assertEqual(reaction.findtext("ConcUnit"), "mol/m3"); self.assertEqual(reaction.findtext("VelUnit"), "mol/[m3.s]")
        self.assertEqual(float(reaction.findtext("A_Forward")), 1e-3); self.assertEqual(float(reaction.findtext("E_Forward")), 50000.0)
        orders = {c.get("Name"): c.get("DirectOrder") for c in reaction.findall("./Compounds/Compound")}
        self.assertEqual(orders, {"Ethyl acetate": "1.0", "Water": "0.0"})
        obj = out.find("SimulationObject")
        self.assertEqual(obj.findtext("ReactorSizingType"), "Length"); self.assertEqual(obj.findtext("NumberOfTubes"), "2")
        self.assertAlmostEqual(float(obj.findtext("Volume")), volume_m3(node))

    def test_patch_missing_object_fails(self):
        with self.assertRaises(ReactorError): apply_patches(XML, {"nope": reactor_patch(reactor())})

    def test_read_kinetic(self):
        def stream(flow, x): return {"molar_flow_mol_s": flow, "phases": [{"compounds": {"Ethyl acetate": {"mole_fraction": x}}}]}
        unit = {"properties": {"Residence time": {"value": "981"}, "Volume": {"value": "1"}, "Heat load": {"value": "10.3"}, "Outlet Temperature": {"value": "50"}}}
        result = read_kinetic(unit, reactor(), stream(50, 0.02), stream(50, 0.01))
        self.assertAlmostEqual(result["conversion"], 0.5); self.assertEqual(result["residence_time_s"], 981.0)
        with self.assertRaises(ReactorError): read_kinetic({"properties": {}}, reactor(), stream(50, 0.02), stream(50, 0.01))
        with self.assertRaises(ReactorError): read_kinetic(unit, reactor(), stream(50, 0), stream(50, 0))


if __name__ == "__main__":
    unittest.main()
