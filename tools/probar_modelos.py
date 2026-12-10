"""Prueba cada paquete de propiedades que informa el motor, incluidos los que SimProX no ofrece, en SimProX y en DWSIM de escritorio.

Sirve para decidir qué modelos incorporar. Para cada modelo y cada mezcla de prueba se calienta una corriente con un
calentador, se calcula con el motor (sin el filtro de modelos de SimProX), y el mismo proceso, con las corrientes de producto
borradas, se recalcula en DWSIM de escritorio y se comparan los resultados con las tolerancias de los demás contrastes.

Que un modelo calcule no significa que sea adecuado para la mezcla: la prueba solo informa si el motor lo resuelve y si
SimProX y escritorio coinciden. Los modelos para sistemas especiales (electrolitos, aceites, CAPE-OPEN) pueden fallar con
mezclas comunes por diseño.

Uso (Windows, PowerShell 7; carpeta de salida nueva):
    python tools/probar_modelos.py --engine-root .local/runtime --output .local/validation/modelos
    python tools/probar_modelos.py --engine-root .local/runtime --output .local/validation/modelos-uniquac --modelos UNIQUAC,UNIFAC
    python tools/probar_modelos.py --engine-root .local/runtime --listar
"""
import argparse, copy, json, os, re, shutil, sys, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
import casos_dificiles as cd  # noqa: E402
import contrastar_ejemplos as ce  # noqa: E402
from server import IsolatedEngine, MODELS, simulate  # noqa: E402

MEZCLAS = {
    'agua': {'compounds': ['Water'], 'composition': {'Water': 1}, 'T_in': 20, 'T_out': 60, 'P_kPa': 101.325},
    'agua-etanol': {'compounds': ['Water', 'Ethanol'], 'composition': {'Water': 0.5, 'Ethanol': 0.5}, 'T_in': 20, 'T_out': 90, 'P_kPa': 101.325},
    'metano-etano': {'compounds': ['Methane', 'Ethane'], 'composition': {'Methane': 0.5, 'Ethane': 0.5}, 'T_in': -100, 'T_out': -50, 'P_kPa': 1000},
}


def paquetes_del_motor(root):
    with IsolatedEngine(root) as engine:
        fid = engine.call('dwsim_flowsheet_create', name='Catálogo de modelos')['flowsheet_id']
        try: return list(engine.call('dwsim_thermo_list_property_packages', flowsheet_id=fid)['property_packages'])
        finally: engine.call('dwsim_flowsheet_close', flowsheet_id=fid)


def armar(modelo, mezcla):
    graph = json.loads((ROOT / 'site/examples/HeaterWater.json').read_text(encoding='utf-8'))
    graph.update(compounds=list(mezcla['compounds']), model=modelo, title='Prueba de modelo')
    for n in graph['nodes']:
        if n['type'] == 'MaterialStream':
            n.update(pressure_kPa=mezcla['P_kPa'], composition=dict(mezcla['composition']), composition_basis='molar')
    graph['nodes'][0]['temperature_C'] = mezcla['T_in']
    graph['nodes'][1]['outlet_C'] = mezcla['T_out']
    return graph


def seguro(texto):
    return re.sub(r'[^A-Za-z0-9]+', '-', texto).strip('-')


def probar(engine_root, desktop_root, carpeta, modelo, nombre, mezcla, todos):
    graph = armar(modelo, mezcla)
    fila, resultado, captura = {}, None, None
    inicio = time.time()
    try:
        with IsolatedEngine(engine_root) as engine:
            engine.get_catalog()['models'] = todos
            captura = ce.CapturaXml(engine)
            resultado = simulate(captura, graph)
        fila['simprox'] = {'estado': 'ok', 'segundos': round(time.time() - inicio, 1)}
        producto = resultado['streams'][graph['nodes'][2]['id']]
        fila['vapor'] = next((p.get('fraction') for p in producto['phases'] if p.get('name') == 'Vapor'), None)
    except Exception as error:
        fila['simprox'] = {'estado': cd.clasificar(error), 'segundos': round(time.time() - inicio, 1), 'mensaje': str(error)[:300]}
    if fila['simprox']['estado'] == 'ok' and captura and captura.xml and not captura.truncated:
        try:
            limpio, _ = ce.borrar_salidas(captura.xml, graph)
            base = Path(carpeta) / f'{seguro(modelo)}__{nombre}'
            entrada = Path(str(base) + '.dwxml'); entrada.write_text("<?xml version='1.0' encoding='utf-8'?>\n" + limpio, encoding='utf-8')
            destino = Path(str(base) + '-escritorio.dwxml')
            fila['escritorio'] = cd.escritorio(entrada, destino, desktop_root)
            if fila['escritorio']['converge']:
                comparacion = ce.comparar(graph, resultado, ce.read_desktop(destino), ce.read_units(destino))
                fila['coinciden'] = comparacion['cumple']
                if not comparacion['cumple']: fila['diferencias'] = comparacion['incumplimientos'][:3]
        except Exception as error:
            fila['escritorio'] = {'converge': False, 'mensaje': 'No se pudo preparar el archivo: ' + str(error)[:300]}
    return fila


def simbolo(fila):
    estado = fila['simprox']['estado']
    if estado != 'ok': return 'rechazado' if estado == 'rechazado' else 'falla'
    if 'escritorio' not in fila: return 'ok (sin escritorio)'
    if not fila['escritorio']['converge']: return 'solo SimProX'
    return 'coinciden' if fila.get('coinciden') else 'DIFIEREN'


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine-root', required=True)
    p.add_argument('--desktop-root', default=str(Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/DWSIM'))
    p.add_argument('--output')
    p.add_argument('--listar', action='store_true', help='Solo lista los paquetes que informa el motor y cuáles ofrece SimProX.')
    p.add_argument('--modelos', default='', help='Texto contenido en el nombre, separado por comas (por ejemplo UNIQUAC,GERG).')
    p.add_argument('--mezclas', default='', help='Nombres separados por coma: ' + ', '.join(MEZCLAS) + '. Por defecto todas.')
    args = p.parse_args()
    todos = paquetes_del_motor(args.engine_root)
    if args.listar:
        for nombre in todos: print(('SimProX  ' if nombre in MODELS else 'no       ') + nombre)
        print(f'\n{len(todos)} paquetes informados por el motor; {len([m for m in todos if m in MODELS])} los ofrece SimProX.')
        return
    if not args.output: raise SystemExit('Falta --output (o usar --listar).')
    if not shutil.which('pwsh'): raise SystemExit('Falta PowerShell 7 (pwsh) en el PATH. Instalarlo con: winget install --id Microsoft.PowerShell, y abrir una terminal nueva.')
    salida = Path(args.output).resolve()
    if salida.exists() and any(salida.iterdir()): raise SystemExit('La carpeta de salida ya existe y no está vacía; usar una nueva.')
    salida.mkdir(parents=True, exist_ok=True)
    filtros = [t.strip().lower() for t in args.modelos.split(',') if t.strip()]
    elegidas = [m for m in todos if not filtros or any(f in m.lower() for f in filtros)]
    nombres = [m.strip() for m in args.mezclas.split(',') if m.strip()] or list(MEZCLAS)
    desconocidas = set(nombres) - set(MEZCLAS)
    if desconocidas: raise SystemExit('Mezclas desconocidas: ' + ', '.join(sorted(desconocidas)))
    informe = {'simulator': 'SimProx', 'version': json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version'],
               'utc': datetime.now(timezone.utc).isoformat(), 'reference': 'DWSIM Open Source instalado 10.2.15.0 · Automation3',
               'paquetes_del_motor': todos, 'ofrecidos_por_simprox': [m for m in todos if m in MODELS], 'mezclas': MEZCLAS, 'modelos': {}}
    for modelo in elegidas:
        informe['modelos'][modelo] = {'ofrecido': modelo in MODELS, 'mezclas': {}}
        celdas = []
        for nombre in nombres:
            fila = probar(args.engine_root, args.desktop_root, salida, modelo, nombre, MEZCLAS[nombre], todos)
            informe['modelos'][modelo]['mezclas'][nombre] = fila
            celdas.append(f'{nombre}: {simbolo(fila)}')
        print(f"{'*' if modelo in MODELS else ' '} {modelo[:46]:46} | " + ' | '.join(celdas), flush=True)
    (salida / 'report.json').write_text(json.dumps(informe, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    print('\n* = lo ofrece SimProX hoy')


if __name__ == '__main__':
    main()
