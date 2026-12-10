import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
import casos_dificiles as cd  # noqa: E402
import column  # noqa: E402
import reactor  # noqa: E402
from server import InputError  # noqa: E402


class CasosDificilesTests(unittest.TestCase):
    def test_cada_variante_cambia_el_ejemplo_y_pasa_la_validacion_de_campos(self):
        ids = [v[0] for v in cd.VARIANTES]
        self.assertEqual(len(ids), len(set(ids)))
        for ident, base, _, mutar in cd.VARIANTES:
            original = json.loads((ROOT / 'site/examples' / f'{base}.json').read_text(encoding='utf-8'))
            graph = copy.deepcopy(original)
            mutar(graph)
            self.assertNotEqual(graph, original, ident)
            for node in graph['nodes']:
                if column.is_shortcut(node): column.validate_shortcut(node, graph['compounds'])
                elif column.is_rigorous(node): column.validate_rigorous(node)
                elif reactor.is_kinetic(node): reactor.validate_kinetic(node, node['name'], graph['compounds'])

    def test_clasifica_resultados(self):
        self.assertEqual(cd.clasificar(InputError('T-101: la columna no convergió')), 'sin_convergencia')
        self.assertEqual(cd.clasificar(InputError('Campo inválido')), 'rechazado')
        self.assertEqual(cd.clasificar(RuntimeError('alcanzó el límite de 45 segundos')), 'tiempo_agotado')

    def test_ajusta_iteraciones_solo_si_existen(self):
        xml, hay = cd.ajustar_iteraciones('<a><MaxIterations>100</MaxIterations></a>')
        self.assertTrue(hay)
        self.assertIn('<MaxIterations>1000</MaxIterations>', xml)
        self.assertFalse(cd.ajustar_iteraciones('<a/>')[1])


class CierreDelMotorTests(unittest.TestCase):
    def test_un_pipe_roto_al_cerrar_no_tapa_el_error_del_trabajo(self):
        import server
        from unittest.mock import MagicMock
        engine = server.IsolatedEngine.__new__(server.IsolatedEngine)
        engine.timer = MagicMock()
        engine.process = MagicMock()
        engine.process.poll.return_value = None
        engine.process.stdin.close.side_effect = OSError(22, 'Invalid argument')
        engine.process.stdout.close.side_effect = OSError(22, 'Invalid argument')
        engine.__exit__(None, None, None)
        engine.process.kill.assert_called_once()
        engine.process.stdout.close.assert_called_once()

    def test_el_limite_del_trabajo_se_puede_medir_con_otro_valor(self):
        import server
        self.assertEqual(server.JOB_LIMIT_S, 45)


if __name__ == '__main__':
    unittest.main()
