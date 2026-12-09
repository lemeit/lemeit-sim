import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path

LANZADOR = Path(__file__).resolve().parents[3] / 'desktop' / 'debian' / 'simprox'


class LanzadorDebianTests(unittest.TestCase):
    """El lanzador solo activa el modo de compatibilidad gráfica cuando se lo piden (issue #238)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)
        falso = self.home / 'falso'
        falso.write_text('#!/bin/sh\nprintf "%s|%s" "${WEBKIT_DISABLE_COMPOSITING_MODE-sin}" "$*"\n')
        falso.chmod(falso.stat().st_mode | stat.S_IXUSR)
        self.falso = falso

    def ejecutar(self, *args, **env):
        base = {'PATH': os.environ['PATH'], 'HOME': str(self.home), 'SIMPROX_BIN': str(self.falso)}
        base.update(env)
        return subprocess.run(['sh', str(LANZADOR), *args], env=base, capture_output=True, text=True, check=True).stdout

    def archivo(self):
        ruta = self.home / '.config' / 'simprox' / 'compat-graficos'
        ruta.parent.mkdir(parents=True)
        ruta.touch()

    def test_por_defecto_no_cambia_nada_y_pasa_los_argumentos(self):
        self.assertEqual(self.ejecutar('a.simx'), 'sin|a.simx')

    def test_variable_activa_el_modo(self):
        self.assertEqual(self.ejecutar(SIMPROX_COMPAT_GRAFICOS='1'), '1|')

    def test_archivo_del_usuario_activa_el_modo(self):
        self.archivo()
        self.assertEqual(self.ejecutar(), '1|')

    def test_variable_cero_anula_el_archivo(self):
        self.archivo()
        self.assertEqual(self.ejecutar(SIMPROX_COMPAT_GRAFICOS='0'), 'sin|')

    def test_respeta_un_valor_fijado_por_el_usuario(self):
        self.assertEqual(self.ejecutar(SIMPROX_COMPAT_GRAFICOS='1', WEBKIT_DISABLE_COMPOSITING_MODE='0'), '0|')

    def test_respeta_xdg_config_home(self):
        otra = self.home / 'xdg' / 'simprox'
        otra.mkdir(parents=True)
        (otra / 'compat-graficos').touch()
        self.assertEqual(self.ejecutar(XDG_CONFIG_HOME=str(self.home / 'xdg')), '1|')


if __name__ == '__main__':
    unittest.main()
