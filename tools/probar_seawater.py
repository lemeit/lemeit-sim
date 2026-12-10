"""Prueba Seawater IAPWS-08 con agua y cada compuesto que podría hacer de sal, en SimProX y en DWSIM de escritorio.

El modelo falla con agua sola o con mezclas orgánicas («Salt compound not found»). Esta herramienta busca en el catálogo del
motor los compuestos cuyo nombre sugiere una sal y calienta una corriente de agua con 1 % molar de cada uno.

Uso (Windows, PowerShell 7; carpeta de salida nueva):
    python tools/probar_seawater.py --engine-root .local/runtime --output .local/validation/seawater
"""
import argparse, json, os, shutil, sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
import probar_modelos as pm  # noqa: E402
from server import IsolatedEngine  # noqa: E402

MODELO = 'Seawater IAPWS-08'
PISTAS = ('salt', 'sodium chloride', 'nacl', 'sea', 'brine')


def candidatos(engine_root):
    with IsolatedEngine(engine_root) as engine:
        nombres = [c for c in engine.call('dwsim_thermo_list_compounds')['compounds'] if c.strip()]
    return [n for n in nombres if any(k in n.lower() for k in PISTAS)], nombres


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine-root', required=True)
    p.add_argument('--desktop-root', default=str(Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/DWSIM'))
    p.add_argument('--output', required=True)
    p.add_argument('--compuestos', default='', help='Nombres exactos separados por coma, si se quiere probar otros además de los hallados.')
    args = p.parse_args()
    if not shutil.which('pwsh'): raise SystemExit('Falta PowerShell 7 (pwsh) en el PATH.')
    salida = Path(args.output).resolve()
    if salida.exists() and any(salida.iterdir()): raise SystemExit('La carpeta de salida ya existe y no está vacía; usar una nueva.')
    salida.mkdir(parents=True, exist_ok=True)
    hallados, todos = candidatos(args.engine_root)
    extra = [c.strip() for c in args.compuestos.split(',') if c.strip()]
    sales = list(dict.fromkeys(hallados + extra))
    print('Compuestos del catálogo que sugieren una sal:', ', '.join(hallados) or '(ninguno)')
    paquetes = pm.paquetes_del_motor(args.engine_root)
    informe = {'simulator': 'SimProx', 'utc': datetime.now(timezone.utc).isoformat(), 'modelo': MODELO,
               'compuestos_hallados': hallados, 'catalogo': len(todos), 'pruebas': {}}
    for sal in sales:
        mezcla = {'compounds': ['Water', sal], 'composition': {'Water': 0.99, sal: 0.01}, 'T_in': 20, 'T_out': 60, 'P_kPa': 101.325}
        fila = pm.probar(args.engine_root, args.desktop_root, salida, MODELO, 'agua-' + pm.seguro(sal), mezcla, paquetes)
        informe['pruebas'][sal] = fila
        detalle = fila['simprox'].get('mensaje') or (fila.get('escritorio') or {}).get('mensaje') or ''
        print(f'Water + {sal}: {pm.simbolo(fila)} {detalle[:160]}', flush=True)
    (salida / 'report.json').write_text(json.dumps(informe, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
