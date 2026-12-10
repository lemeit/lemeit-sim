import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
import probar_modelos as pm  # noqa: E402
from server import MODELS, validate_graph  # noqa: E402


class ProbarModelosTests(unittest.TestCase):
    def test_arma_un_calentador_valido_para_cada_mezcla(self):
        for nombre, mezcla in pm.MEZCLAS.items():
            graph = pm.armar('Peng-Robinson (PR)', mezcla)
            validate_graph(graph, {'compounds': mezcla['compounds'], 'models': ['Peng-Robinson (PR)']})
            self.assertEqual(graph['compounds'], mezcla['compounds'], nombre)
            self.assertEqual(graph['nodes'][1]['outlet_C'], mezcla['T_out'])

    def test_nombres_de_archivo_seguros(self):
        self.assertEqual(pm.seguro("Raoult's Law"), 'Raoult-s-Law')
        self.assertTrue(set(pm.seguro(m)) <= set('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-') for m in MODELS)

    def test_simbolos(self):
        self.assertEqual(pm.simbolo({'simprox': {'estado': 'rechazado'}}), 'rechazado')
        self.assertEqual(pm.simbolo({'simprox': {'estado': 'ok'}, 'escritorio': {'converge': True}, 'coinciden': True}), 'coinciden')
        self.assertEqual(pm.simbolo({'simprox': {'estado': 'ok'}, 'escritorio': {'converge': False}}), 'solo SimProX')


if __name__ == '__main__':
    unittest.main()
