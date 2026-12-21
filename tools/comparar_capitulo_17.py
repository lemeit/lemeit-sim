"""Corre en SimProX los casos del capítulo 17 de la wiki («Modelos termodinámicos: ecuaciones y ejemplos»).

El capítulo calculó los ejemplos con bibliotecas de Python (thermo, chemicals, iapws, CoolProp, feos). Este programa corre los
mismos estados con el motor DWSIM 10.2.15 que usa SimProX (sin el filtro de modelos de la interfaz), así se ve la diferencia real.
Para cada caso se arma una corriente en el estado pedido, un calentador que la deja a esa misma temperatura y se lee la corriente
de salida: fracción de vapor, composición de cada fase y densidad. Las temperaturas de burbuja y las presiones de saturación se
buscan por bisección (el motor responde si hay o no vapor). Es informativo: no hay tolerancias que aprobar.

Uso (Windows, PowerShell; carpeta de salida nueva):
    python tools/comparar_capitulo_17.py --engine-root .local/runtime --output .local/validation/capitulo-17
    python tools/comparar_capitulo_17.py --engine-root .local/runtime --output .local/validation/capitulo-17b --casos 2,3
    python tools/comparar_capitulo_17.py --listar
"""
import argparse, json, sys, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
R = 8.314462618  # J/(mol K)

ACTIVIDAD = ["Raoult's Law", 'NRTL', 'Wilson', 'UNIQUAC', 'UNIFAC', 'Modified UNIFAC (Dortmund)', 'Modified UNIFAC (NIST)']
ESTADO = ['Peng-Robinson (PR)', 'Soave-Redlich-Kwong (SRK)', 'Peng-Robinson 1978 (PR78)', 'Peng-Robinson / Lee-Kesler (PR/LK)',
          'Lee-Kesler-Plöcker', 'PC-SAFT (with Association Support) (.NET Code)', 'CoolProp']
CORRELACIONES = ['Chao-Seader', 'Grayson-Streed']

# (numero, titulo, modo, compuestos, composicion (molar), T_C, P_kPa, modelos, referencia del capitulo)
CASOS = [
    (1, 'Agua-etanol 50/50 molar a 1 atm: temperatura de burbuja', 'burbuja_T', ['Ethanol', 'Water'], {'Ethanol': .5, 'Water': .5}, None, 101.325, ACTIVIDAD,
     'Cap. 17, ej. 2: Raoult 86,9 °C; NRTL 79,7 °C (y_etanol 0,692 y 0,658)'),
    (2, 'Nitrógeno a 25 °C y 3 bar: factor de compresibilidad', 'estado', ['Nitrogen'], {'Nitrogen': 1}, 25, 300, ESTADO,
     'Cap. 17, ej. 3: Z = 0,99867 (PR) y 0,99984 (SRK)'),
    (3, 'Propano a 300 K: presión de saturación', 'saturacion_P', ['Propane'], {'Propane': 1}, 26.85, None, ESTADO + CORRELACIONES,
     'Cap. 17, ej. 4 y 9: 9,976 bar (PR), 10,087 (SRK), 9,977 (CoolProp)'),
    (4, 'Metano-etano 50/50 molar, 10 bar y -75 °C: flash', 'estado', ['Methane', 'Ethane'], {'Methane': .5, 'Ethane': .5}, -75, 1000, ESTADO + CORRELACIONES,
     'Cap. 17, ej. 5: PR beta 0,523, x_CH4 0,175, y_CH4 0,796; SRK 0,526, 0,170, 0,798'),
    (5, 'Propano a 400 K y 40 bar: factor de compresibilidad', 'estado', ['Propane'], {'Propane': 1}, 126.85, 4000, ESTADO,
     'Cap. 17, ej. 7: Z = 0,676 (PR), 0,688 (Lee-Kesler), 0,697 (CoolProp)'),
    (6, 'Metano a 150 K: presión de saturación', 'saturacion_P', ['Methane'], {'Methane': 1}, -123.15, None, ESTADO,
     'Cap. 17, ej. 8: 10,41 bar (PC-SAFT), 10,40 (CoolProp)'),
    (7, 'Agua líquida a 3 MPa y 300 K', 'estado', ['Water'], {'Water': 1}, 26.85, 3000, ['Steam Tables (IAPWS-IF97)', 'CoolProp'],
     'Cap. 17, ej. 10: v = 0,0010021517 m3/kg (rho = 997,85 kg/m3)'),
    (8, 'Agua líquida a 20 °C y 1 atm', 'estado', ['Water'], {'Water': 1}, 20, 101.325, ['Steam Tables (IAPWS-IF97)', 'CoolProp'],
     'Cap. 17, ej. 12: rho = 998,206 (IF97) y 998,207 (CoolProp) kg/m3'),
    (9, 'Agua de mar a 25 °C y 101,325 kPa (35 g/kg de sal)', 'estado', ['Water', 'Salt'], {'Water': .965, 'Salt': .035}, 25, 101.325, ['Seawater IAPWS-08'],
     'Cap. 17, ej. 11: rho = 1023,22 kg/m3 (en masa, no molar)'),
    (10, 'Agua de mar a 25 °C y 101,325 kPa (120 g/kg de sal)', 'estado', ['Water', 'Salt'], {'Water': .88, 'Salt': .12}, 25, 101.325, ['Seawater IAPWS-08'],
     'Cap. 17, ej. 11: rho = 1087,91 kg/m3 (en masa, no molar)'),
    (11, 'Agua pura a 25 °C y 101,325 kPa con el modelo de agua de mar', 'estado', ['Water', 'Salt'], {'Water': 1, 'Salt': 0}, 25, 101.325, ['Seawater IAPWS-08'],
     'Cap. 17, ej. 11: rho = 997,05 kg/m3 (SimProX lo rechaza sin sal: se informa lo que ocurra)'),
]
EN_MASA = {9, 10, 11}


def armar(modelo, compuestos, composicion, T_C, P_kPa, masa):
    graph = json.loads((ROOT / 'site/examples/HeaterWater.json').read_text(encoding='utf-8'))
    graph.update(compounds=list(compuestos), model=modelo, title='Capítulo 17')
    for n in graph['nodes']:
        if n['type'] == 'MaterialStream':
            n.update(pressure_kPa=P_kPa, composition=dict(composicion), composition_basis='mass' if masa else 'molar')
            n['temperature_C'] = T_C
    graph['nodes'][1]['outlet_C'] = T_C
    graph['nodes'][1].pop('split', None)
    return graph


def leer(resultado, graph, T_C, P_kPa):
    s = resultado['streams'][graph['nodes'][2]['id']]
    fases = {p.get('name'): p for p in s['phases']}
    vapor = fases.get('Vapor')
    liquidos = [p for n, p in fases.items() if n and 'iquid' in n and p.get('fraction', 0) > 1e-9]
    liquido = max(liquidos, key=lambda p: p['fraction']) if liquidos else None
    beta = vapor.get('fraction', 0) if vapor else 0.0
    ref = vapor if beta > 0.5 else (liquido or s['phases'][0])
    salida = {'vapor': beta, 'fases': sorted(fases)}
    if s.get('molar_flow_mol_s') and ref.get('density_kg_m3'):
        masa_molar = s['mass_flow_kg_s'] / s['molar_flow_mol_s']
        salida.update(rho_kg_m3=ref['density_kg_m3'], Z=P_kPa * 1000 * masa_molar / (ref['density_kg_m3'] * R * (T_C + 273.15)), masa_molar_g_mol=masa_molar * 1000)
    if vapor and beta > 1e-9: salida['y'] = {c: v['mole_fraction'] for c, v in vapor['compounds'].items()}
    if liquido: salida['x'] = {c: v['mole_fraction'] for c, v in liquido['compounds'].items()}
    return salida


def correr(engine_root, todos, modelo, caso, T_C, P_kPa):
    from server import IsolatedEngine, simulate
    _, _, _, compuestos, composicion, _, _, _, _ = caso
    graph = armar(modelo, compuestos, composicion, T_C, P_kPa, caso[0] in EN_MASA)
    with IsolatedEngine(engine_root) as engine:
        engine.get_catalog()['models'] = todos
        return leer(simulate(engine, graph), graph, T_C, P_kPa)


def biseccion(f, bajo, alto, tolerancia):
    """f(x) verdadero = hay vapor. Devuelve el límite entre (sin vapor) y (con vapor)."""
    while alto - bajo > tolerancia:
        medio = (alto + bajo) / 2
        if f(medio): alto = medio
        else: bajo = medio
    return (alto + bajo) / 2


def ejecutar(engine_root, todos, caso, modelo):
    numero, titulo, modo, compuestos, composicion, T_C, P_kPa, _, _ = caso
    if modo == 'estado': return correr(engine_root, todos, modelo, caso, T_C, P_kPa)
    if modo == 'burbuja_T':
        con_vapor = lambda T: correr(engine_root, todos, modelo, caso, T, P_kPa)['vapor'] > 1e-6
        T = biseccion(con_vapor, 60.0, 110.0, 0.05)
        punto = correr(engine_root, todos, modelo, caso, T + 0.05, P_kPa)
        return {'T_burbuja_C': round(T, 2), 'y_primer_vapor': punto.get('y')}
    if modo == 'saturacion_P':
        con_vapor = lambda P: correr(engine_root, todos, modelo, caso, T_C, P)['vapor'] > 0.5
        # Con más presión no hay vapor: se invierte el sentido de la bisección sobre P.
        bajo, alto = 200.0, 3000.0
        while alto - bajo > 2.0:
            medio = (alto + bajo) / 2
            if con_vapor(medio): bajo = medio
            else: alto = medio
        return {'P_saturacion_bar': round((alto + bajo) / 2 / 100, 3)}
    raise ValueError(modo)


def resumen(r):
    if 'error' in r: return 'ERROR: ' + r['error'][:90]
    partes = []
    if 'T_burbuja_C' in r:
        y = (r.get('y_primer_vapor') or {}).get('Ethanol')
        return f"{r['T_burbuja_C']:.1f} °C" + (f'; y_etanol {y:.3f}' if y is not None else '')
    if 'P_saturacion_bar' in r: return f"{r['P_saturacion_bar']:.2f} bar"
    partes.append(f"beta {r['vapor']:.3f}")
    if r.get('Z') is not None and 'x' not in r: partes.append(f"Z {r['Z']:.4f}")
    if r.get('rho_kg_m3') is not None: partes.append(f"rho {r['rho_kg_m3']:.2f}")
    if 'x' in r and 'y' in r:
        c = next(iter(r['x']))
        partes.append(f"x_{c} {r['x'][c]:.3f} y_{c} {r['y'][c]:.3f}")
    return '; '.join(partes)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine-root')
    p.add_argument('--output')
    p.add_argument('--casos', default='', help='Números separados por coma (por defecto todos).')
    p.add_argument('--listar', action='store_true')
    args = p.parse_args()
    if args.listar:
        for c in CASOS: print(f'{c[0]:>2}  {c[1]}\n      {c[8]}\n      modelos: ' + ', '.join(c[7]))
        return
    if not args.engine_root or not args.output: raise SystemExit('Faltan --engine-root y --output (o usar --listar).')
    salida = Path(args.output).resolve()
    if salida.exists() and any(salida.iterdir()): raise SystemExit('La carpeta de salida ya existe y no está vacía; usar una nueva.')
    salida.mkdir(parents=True, exist_ok=True)
    from server import IsolatedEngine
    with IsolatedEngine(args.engine_root) as engine:
        fid = engine.call('dwsim_flowsheet_create', name='Catálogo')['flowsheet_id']
        todos = list(engine.call('dwsim_thermo_list_property_packages', flowsheet_id=fid)['property_packages'])
        engine.call('dwsim_flowsheet_close', flowsheet_id=fid)
    elegidos = {int(x) for x in args.casos.split(',') if x.strip()} or {c[0] for c in CASOS}
    informe = {'version': json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version'], 'utc': datetime.now(timezone.utc).isoformat(),
               'motor': 'DWSIM 10.2.15 (el de SimProX)', 'casos': {}}
    for caso in CASOS:
        if caso[0] not in elegidos: continue
        print(f'\n[{caso[0]}] {caso[1]}\n    Capítulo: {caso[8]}', flush=True)
        informe['casos'][caso[0]] = {'titulo': caso[1], 'capitulo': caso[8], 'modelos': {}}
        for modelo in caso[7]:
            inicio = time.time()
            try: r = ejecutar(args.engine_root, todos, caso, modelo)
            except Exception as error: r = {'error': str(error)}
            informe['casos'][caso[0]]['modelos'][modelo] = r
            print(f'    {modelo[:44]:44} {resumen(r)}   ({time.time() - inicio:.0f} s)', flush=True)
        (salida / 'report.json').write_text(json.dumps(informe, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'\nListo: {salida / "report.json"}')


if __name__ == '__main__':
    main()
