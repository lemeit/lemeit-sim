"""Sonda del «Separador de componentes» de DWSIM 10.2.15 con el motor de SimProX (solo descubre; no activa nada).

Busca cómo expone dwsim-mcp la operación ComponentSeparator (nombre del tipo, propiedades, puertos) y qué XML genera,
para poder diseñar el equipo de SimProX con datos reales. No modifica el repositorio: escribe un informe JSON.

Uso (Windows, PowerShell, desde la carpeta del repositorio):
    python tools/probe_separador_componentes.py --engine-root .local/runtime --output .local/validation/separador.json
"""
import argparse, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

TIPOS = ['ComponentSeparator', 'Component Separator', 'ComponentSeparatorOp', 'SolidsSeparator', 'Splitter']
COMPUESTOS = ['Water', 'Acetic acid', '1-Hexanol']


def intentar(engine, fid, tool, **kw):
    try:
        return {'ok': True, 'resultado': engine.call(tool, flowsheet_id=fid, **kw)}
    except Exception as error:  # el mensaje de error lista los valores válidos y sirve para descubrir
        return {'ok': False, 'error': str(error)}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine-root', required=True)
    p.add_argument('--output', required=True)
    args = p.parse_args()
    from server import IsolatedEngine
    informe = {'pasos': {}}
    with IsolatedEngine(args.engine_root) as engine:
        compuestos = engine.call('dwsim_thermo_list_compounds')
        nombres = compuestos if isinstance(compuestos, list) else compuestos.get('compounds', compuestos)
        informe['compuestos_hexanol_acetico'] = [c for c in (nombres if isinstance(nombres, list) else [])
                                                 if re.search(r'hexanol|acetic', json.dumps(c).lower())][:20]
        fid = engine.call('dwsim_flowsheet_create', name='Sonda separador')['flowsheet_id']
        try:
            informe['pasos']['compuestos'] = intentar(engine, fid, 'dwsim_thermo_add_compounds', names=COMPUESTOS)
            informe['pasos']['modelo'] = intentar(engine, fid, 'dwsim_thermo_set_property_package', name='NRTL')
            informe['pasos']['alimentacion'] = intentar(
                engine, fid, 'dwsim_stream_add_material', name='F1', temperature_C=25, pressure_kPa=101.325, mass_flow=100 / 3600,
                composition={'Water': 0.82, 'Acetic acid': 0.18, '1-Hexanol': 0.0})
            tipo_ok = None
            for tipo in TIPOS:
                r = intentar(engine, fid, 'dwsim_unitop_add', type=tipo, name='SEP')
                informe['pasos'][f'add_{tipo}'] = r
                if r['ok'] and tipo != 'Splitter':
                    tipo_ok = tipo
                    break
                if r['ok']: engine.call('dwsim_flowsheet_list_objects', flowsheet_id=fid)
            informe['tipo_encontrado'] = tipo_ok
            if tipo_ok:
                informe['pasos']['propiedad_inexistente'] = intentar(engine, fid, 'dwsim_unitop_set', name='SEP', properties={'__no_existe__': 1})
                informe['pasos']['conectar_alimentacion'] = intentar(engine, fid, 'dwsim_unitop_connect', unitop='SEP', feed_stream='F1', feed_port=0)
                for puerto, nombre in ((0, 'S1'), (1, 'S2')):
                    engine.call('dwsim_stream_add_material', flowsheet_id=fid, name=nombre)
                    informe['pasos'][f'conectar_salida_{puerto}'] = intentar(engine, fid, 'dwsim_unitop_connect', unitop='SEP', product_stream=nombre, product_port=puerto)
                informe['pasos']['puerto_invalido'] = intentar(engine, fid, 'dwsim_unitop_connect', unitop='SEP', product_stream='S1', product_port=7)
                informe['pasos']['resultados_sin_resolver'] = intentar(engine, fid, 'dwsim_unitop_get_results', name='SEP')
                xml = intentar(engine, fid, 'dwsim_flowsheet_get_xml')
                if xml['ok'] and xml['resultado'].get('xml'):
                    texto = xml['resultado']['xml']
                    informe['xml_truncado'] = bool(xml['resultado'].get('truncated'))
                    for m in re.finditer(r'<SimulationObject>.*?</SimulationObject>', texto, re.S):
                        if 'SEP' in m.group(0)[:600] or tipo_ok.replace(' ', '') in m.group(0)[:600]:
                            informe['xml_equipo'] = m.group(0)[:6000]
                            break
        finally:
            engine.call('dwsim_flowsheet_close', flowsheet_id=fid)
    salida = Path(args.output)
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps(informe, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps({k: v for k, v in informe.items() if k != 'xml_equipo'}, ensure_ascii=False, indent=1)[:4000])
    print('\nGuardado en', salida)


if __name__ == '__main__':
    main()
