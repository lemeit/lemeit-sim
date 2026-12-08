"""Columna de destilación shortcut (0.63): validación, ajuste del XML del flowsheet y lectura de resultados.

El conector MCP 10.2.15 no permite indicar los compuestos clave (`m_lightkey`, `m_heavykey`) de la columna
shortcut de DWSIM. SimProX arma el proceso con el MCP, exporta el XML del flowsheet, completa las
especificaciones de la columna en ese XML y lo vuelve a cargar con `dwsim_flowsheet_load`. No se modifica
DWSIM ni el conector. Requiere que el motor corra en la misma máquina que el gateway.
"""
import math
import os
import shutil
import tempfile
import xml.etree.ElementTree as ET

CONDENSER_TYPES = {'total': 'TotalCond', 'partial': 'PartialCond'}


class ColumnError(ValueError):
    pass


def is_shortcut(node):
    return isinstance(node, dict) and node.get('type') == 'ShortcutColumn'


def _number(value, label, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise ColumnError(f'{label}: ingresá un número entre {low:g} y {high:g}.')
    return float(value)


def validate_shortcut(node, compounds):
    """Comprueba los campos propios de la columna shortcut. Lanza ColumnError con mensaje didáctico."""
    name = node['name']
    light, heavy = node.get('light_key'), node.get('heavy_key')
    if light not in compounds: raise ColumnError(f'{name}: elegí el componente clave ligero entre los compuestos del proceso.')
    if heavy not in compounds: raise ColumnError(f'{name}: elegí el componente clave pesado entre los compuestos del proceso.')
    if light == heavy: raise ColumnError(f'{name}: los componentes clave ligero y pesado deben ser distintos.')
    _number(node.get('lk_in_bottoms'), f'{name}: fracción molar del clave ligero en el fondo', 1e-9, 0.5)
    _number(node.get('hk_in_distillate'), f'{name}: fracción molar del clave pesado en el destilado', 1e-9, 0.5)
    _number(node.get('reflux_ratio'), f'{name}: relación de reflujo L/D', 0.01, 1000)
    _number(node.get('condenser_pressure_kPa'), f'{name}: presión del condensador (kPa)', 0.1, 100000)
    _number(node.get('reboiler_pressure_kPa'), f'{name}: presión del reboiler (kPa)', 0.1, 100000)
    if node.get('condenser_type', 'total') not in CONDENSER_TYPES: raise ColumnError(f'{name}: tipo de condensador inválido.')


def column_values(node):
    """Valores del XML de DWSIM (SI: Pa, fracciones molares, L/D)."""
    return {
        'm_lightkey': node['light_key'], 'm_heavykey': node['heavy_key'],
        'm_lightkeymolarfrac': repr(float(node['lk_in_bottoms'])), 'm_heavykeymolarfrac': repr(float(node['hk_in_distillate'])),
        'm_refluxratio': repr(float(node['reflux_ratio'])),
        'm_condenserpressure': repr(float(node['condenser_pressure_kPa']) * 1000), 'm_boilerpressure': repr(float(node['reboiler_pressure_kPa']) * 1000),
        'condtype': CONDENSER_TYPES[node.get('condenser_type', 'total')],
    }


def patch_xml(xml_text, patches):
    """patches: {id_del_objeto_en_DWSIM: {campo_xml: valor}}. Devuelve el XML modificado."""
    root = ET.fromstring(xml_text)
    pending = dict(patches)
    for element in root.iter('SimulationObject'):
        ident = element.findtext('Name')
        if ident not in pending: continue
        if not (element.findtext('Type') or '').endswith('ShortcutColumn'):
            raise ColumnError('El motor no informó una columna shortcut donde se esperaba.')
        for key, value in pending.pop(ident).items():
            child = element.find(key)
            if child is None: raise ColumnError(f'El motor no exportó el campo {key} de la columna.')
            child.text = value
    if pending: raise ColumnError('No se encontró la columna en el proceso exportado por el motor.')
    return ET.tostring(root, encoding='unicode')


def reload_with_patches(call, close, load, patches):
    """Exporta el flowsheet, aplica patches y lo recarga. Devuelve el nuevo identificador de flowsheet.

    call(tool, **kw): llamada al motor sobre el flowsheet actual; close(): cierra el actual; load(path): carga y devuelve el id.
    """
    exported = call('dwsim_flowsheet_get_xml')
    if exported.get('truncated'): raise ColumnError('El proceso supera el tamaño de lectura del motor.')
    patched = patch_xml(exported['xml'], patches)
    folder = tempfile.mkdtemp(prefix='simprox-col-')
    try:
        path = os.path.join(folder, 'columna.dwxml')
        with open(path, 'w', encoding='utf-8') as handle: handle.write(patched)
        new_id = load(path)
    finally:
        shutil.rmtree(folder, ignore_errors=True)
    close()
    return new_id


def _float(properties, key, label):
    try: value = float(properties[key]['value'])
    except (KeyError, TypeError, ValueError): raise ColumnError(f'El motor no informó {label} de la columna.')
    if not math.isfinite(value): raise ColumnError(f'El motor devolvió un valor no finito para {label}.')
    return value


def read_summary(unit):
    """Resumen numérico del resultado de la columna shortcut (en las unidades que informa el motor)."""
    props = unit.get('properties', {})
    return {
        'min_reflux': _float(props, 'Minimum Reflux Ratio', 'la relación de reflujo mínima'),
        'min_stages': _float(props, 'Minimum Stages', 'el número mínimo de etapas'),
        'stages': _float(props, 'Actual Stages', 'el número de etapas teóricas'),
        'feed_stage': _float(props, 'Optimal Feed Stage', 'la etapa óptima de alimentación'),
        'condenser_duty_kW': _float(props, 'Condenser Duty', 'la carga del condensador'),
        'reboiler_duty_kW': _float(props, 'Reboiler Duty', 'la carga del reboiler'),
    }
