import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TAURI = ROOT / 'desktop/src-tauri'


class InstaladorWindowsTests(unittest.TestCase):
    def test_versiones_de_desktop_coinciden(self):
        cargo = re.search(r'^version = "([^"]+)"', (TAURI / 'Cargo.toml').read_text(encoding='utf-8'), re.M).group(1)
        conf = json.loads((TAURI / 'tauri.conf.json').read_text(encoding='utf-8'))['version']
        self.assertEqual(cargo, conf)
        self.assertIn(f'## {cargo} ', (ROOT / 'desktop/CHANGELOG.md').read_text(encoding='utf-8'))
        self.assertIn(cargo, (ROOT / 'desktop/NOVEDADES.txt').read_text(encoding='utf-8-sig'))

    def test_el_instalador_asocia_sim_e_incluye_las_novedades(self):
        bundle = json.loads((TAURI / 'installer-windows.json').read_text(encoding='utf-8'))['bundle']
        self.assertEqual(bundle['fileAssociations'][0]['ext'], ['sim'])
        self.assertEqual(bundle['resources']['../NOVEDADES.txt'], 'NOVEDADES.txt')
        self.assertTrue((TAURI / bundle['windows']['nsis']['installerHooks']).is_file())
        self.assertTrue((ROOT / 'desktop/NOVEDADES.txt').is_file())

    def test_los_ganchos_agregan_un_enlace_que_abre_el_archivo(self):
        texto = (TAURI / 'installer-hooks.nsh').read_text(encoding='utf-8')
        self.assertIn('NSIS_HOOK_PREFINISHPAGE', texto)
        self.assertIn('NSIS_HOOK_POSTINSTALL', texto)
        self.assertIn('compact /u', texto)
        self.assertIn('MUI_FINISHPAGE_LINK_LOCATION', texto)
        self.assertIn('NOVEDADES.txt', texto)


class UnaSolaInstanciaTests(unittest.TestCase):
    def test_un_segundo_doble_clic_avisa_a_la_ventana_abierta(self):
        cargo = (TAURI / 'Cargo.toml').read_text(encoding='utf-8')
        main = (TAURI / 'src/main.rs').read_text(encoding='utf-8')
        editor = (ROOT / 'site/app.js').read_text(encoding='utf-8')
        self.assertIn('tauri-plugin-single-instance', cargo)
        self.assertIn('tauri_plugin_single_instance::init', main)
        self.assertIn("simprox-abrir-proyecto", main)
        self.assertIn("addEventListener('simprox-abrir-proyecto'", editor)
        # El fragmento de apertura depende del proyecto pendiente, no solo de los argumentos del proceso.
        self.assertIn('project.0.lock()', main)


if __name__ == '__main__':
    unittest.main()
