"""Columnas de destilación shortcut (0.63) y rigurosa (0.63.1): validación, ajuste del XML del flowsheet y lectura de resultados.

El conector MCP 10.2.15 no permite indicar los compuestos clave (`m_lightkey`, `m_heavykey`) de la columna
shortcut de DWSIM. SimProX arma el proceso con el MCP, exporta el XML del flowsheet, completa las
especificaciones de la columna en ese XML y lo vuelve a cargar con `dwsim_flowsheet_load`. No se modifica
DWSIM ni el conector. Requiere que el motor corra en la misma máquina que el gateway.
"""
import copy
import math
import os
import shutil
import tempfile
import uuid
import xml.etree.ElementTree as ET

CONDENSER_TYPES = {'total': 'TotalCond', 'partial': 'PartialCond'}


class ColumnError(ValueError):
    pass


def is_shortcut(node):
    return isinstance(node, dict) and node.get('type') == 'ShortcutColumn'


def is_rigorous(node):
    return isinstance(node, dict) and node.get('type') == 'RigorousColumn'


# Especificaciones de la columna rigurosa: (tipo de DWSIM, unidad, límites del valor)
CONDENSER_SPECS = {'reflux_ratio': ('Stream_Ratio', '', 0.01, 1000), 'distillate_mol_s': ('Product_Molar_Flow_Rate', 'mol/s', 1e-6, 1e7)}
REBOILER_SPECS = {'bottoms_mol_s': ('Product_Molar_Flow_Rate', 'mol/s', 1e-6, 1e7), 'reboiler_duty_kW': ('Heat_Duty', 'kW', 1e-6, 1e7)}
MAX_STAGES = 100


def validate_rigorous(node):
    """Campos propios de la columna rigurosa. Etapa 1 = condensador y última = reboiler (convención de DWSIM)."""
    name = node['name']
    stages = node.get('stages')
    if type(stages) is not int or not 4 <= stages <= MAX_STAGES: raise ColumnError(f'{name}: el número de etapas debe ser un entero entre 4 y {MAX_STAGES}.')
    feed = node.get('feed_stage')
    if type(feed) is not int or not 2 <= feed <= stages - 1: raise ColumnError(f'{name}: la etapa de alimentación debe estar entre 2 y {stages - 1} (la 1 es el condensador y la {stages}, el reboiler).')
    cond, reb = node.get('condenser_spec'), node.get('reboiler_spec')
    if cond not in CONDENSER_SPECS: raise ColumnError(f'{name}: elegí la especificación del condensador.')
    if reb not in REBOILER_SPECS: raise ColumnError(f'{name}: elegí la especificación del reboiler.')
    if cond == 'distillate_mol_s' and reb == 'bottoms_mol_s':
        raise ColumnError(f'{name}: no se pueden fijar a la vez el caudal de destilado y el de fondo (suman la alimentación). Elegí el reflujo o la carga del reboiler.')
    for key, table, label in (('condenser_value', CONDENSER_SPECS[cond], 'valor de la especificación del condensador'), ('reboiler_value', REBOILER_SPECS[reb], 'valor de la especificación del reboiler')):
        _number(node.get(key), f'{name}: {label}', table[2], table[3])
    if node.get('condenser_type', 'total') not in ('total', 'partial'): raise ColumnError(f'{name}: el tipo de condensador es inválido.')
    _number(node.get('efficiency', 1), f'{name}: eficiencia de etapa', 0.05, 1)
    if node.get('condenser_type') == 'partial': _number(node.get('vapor_flow_mol_s', 0), f'{name}: caudal de vapor de cabeza (mol/s)', 0, 1e7)
    else: _number(node.get('subcooling_C', 0), f'{name}: subenfriamiento (°C)', 0, 100)
    _number(node.get('condenser_pressure_kPa'), f'{name}: presión del condensador (kPa)', 0.1, 100000)
    _number(node.get('reboiler_pressure_kPa'), f'{name}: presión del reboiler (kPa)', 0.1, 100000)
    if node['reboiler_pressure_kPa'] < node['condenser_pressure_kPa']: raise ColumnError(f'{name}: la presión del reboiler no puede ser menor que la del condensador.')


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
        kind = element.findtext('Type') or ''
        if not (kind.endswith('ShortcutColumn') or kind.endswith('DistillationColumn')):
            raise ColumnError('El motor no informó una columna donde se esperaba.')
        patch = pending.pop(ident)
        if callable(patch):
            patch(element)
            continue
        for key, value in patch.items():
            child = element.find(key)
            if child is None: raise ColumnError(f'El motor no exportó el campo {key} de la columna.')
            child.text = value
    if pending: raise ColumnError('No se encontró la columna en el proceso exportado por el motor.')
    return ET.tostring(root, encoding='unicode')


def rigorous_patch(node, stream_ids):
    """Devuelve la función que completa una columna rigurosa exportada: etapas, alimentación, especificaciones y presiones.

    stream_ids: identificadores de DWSIM de la alimentación, el destilado, el fondo y las corrientes de energía.
    """
    stages_total, feed_stage = node['stages'], node['feed_stage']
    partial = node.get('condenser_type') == 'partial'
    efficiency, subcooling = float(node.get('efficiency', 1)), float(node.get('subcooling_C', 0))
    p_top, p_bottom = node['condenser_pressure_kPa'] * 1000, node['reboiler_pressure_kPa'] * 1000

    def apply(element):
        stage_list = element.find('Stages')
        existing = list(stage_list)
        if len(existing) < 3: raise ColumnError('El motor exportó una columna con menos de tres etapas.')
        top, middle, bottom = existing[0], existing[1], existing[-1]
        for item in existing: stage_list.remove(item)
        stage_list.append(top)
        for number in range(2, stages_total):
            clone = copy.deepcopy(middle)
            clone.find('Name').text = f'Stage{number}'
            clone.find('ID').text = str(uuid.uuid4())
            stage_list.append(clone)
        bottom.find('Name').text = f'Stage{stages_total} (Reboiler)'
        stage_list.append(bottom)
        stages = list(stage_list)
        for index, stage in enumerate(stages):
            stage.find('P').text = repr(p_top + (p_bottom - p_top) * index / (stages_total - 1))
            # La eficiencia de Murphree se aplica a las etapas intermedias; condensador y reboiler son etapas de equilibrio.
            stage.find('Efficiency').text = repr(efficiency if 0 < index < stages_total - 1 else 1.0)
        for tag, value in (('NumberOfStages', str(stages_total)), ('CondenserType', 'Partial_Condenser' if partial else 'Total_Condenser'), ('ColumnPressureDrop', repr(p_bottom - p_top)),
                           ('TotalCondenserSubcoolingDeltaT', repr(0.0 if partial else subcooling)),
                           ('VaporFlowRate', repr(float(node.get('vapor_flow_mol_s', 0))) if partial else '0')):
            child = element.find(tag)
            if child is None: raise ColumnError(f'El motor no exportó el campo {tag} de la columna.')
            child.text = value
        ids = [stage.findtext('ID') for stage in stages]

        for tag in ('MaterialStreams', 'EnergyStreams'):
            container = element.find(tag)
            if container is None: raise ColumnError(f'El motor no exportó {tag} de la columna.')
            for old in list(container): container.remove(old)
        def add(tag, key, stage_id, behavior, kind, phase='L'):
            item = ET.SubElement(element.find(tag), 'Item', {'ID': key})
            for name, value in (('Type', 'DWSIM.UnitOperations.UnitOperations.StreamInformation'), ('ID', key), ('SideOpID', ''), ('StreamPhase', phase),
                                ('StreamBehavior', behavior), ('StreamType', kind), ('StreamPosition', 'Above'), ('AssociatedStage', stage_id)):
                ET.SubElement(item, name).text = value
            ET.SubElement(item, 'Name').text = key
        add('MaterialStreams', stream_ids['feed'], ids[feed_stage - 1], 'Feed', 'Material')
        add('MaterialStreams', stream_ids['distillate'], ids[0], 'Distillate', 'Material')
        if partial: add('MaterialStreams', stream_ids['vapor'], ids[0], 'OverheadVapor', 'Material', 'V')
        add('MaterialStreams', stream_ids['bottoms'], ids[-1], 'BottomsLiquid', 'Material')
        add('EnergyStreams', stream_ids['condenser'], ids[0], 'Distillate', 'Energy')
        add('EnergyStreams', stream_ids['reboiler'], ids[-1], 'BottomsLiquid', 'Energy')
        cond, reb = CONDENSER_SPECS[node['condenser_spec']], REBOILER_SPECS[node['reboiler_spec']]
        found = set()
        for spec in element.find('Specs'):
            ident = spec.get('ID')
            if ident == 'C': kind, value = cond, node['condenser_value']
            elif ident == 'R': kind, value = reb, node['reboiler_value']
            else: continue
            spec.find('SType').text, spec.find('SpecUnit').text, spec.find('SpecValue').text = kind[0], kind[1], repr(float(value))
            found.add(ident)
        if found != {'C', 'R'}: raise ColumnError('El motor no exportó las especificaciones de la columna.')
    return apply


def reload_with_patches(call, close, load, patches, patcher=None, exchange_dir=None):
    """Exporta el flowsheet, aplica patches y lo recarga. Devuelve el nuevo identificador de flowsheet.

    call(tool, **kw): llamada al motor sobre el flowsheet actual; close(): cierra el actual; load(path): carga y devuelve el id.
    exchange_dir: carpeta compartida con el motor cuando este no ve el /tmp del gateway (Debian con PrivateTmp).
    """
    exported = call('dwsim_flowsheet_get_xml')
    if exported.get('truncated'): raise ColumnError('El proceso supera el tamaño de lectura del motor.')
    patched = (patcher or patch_xml)(exported['xml'], patches)
    folder = tempfile.mkdtemp(prefix='simprox-col-', dir=exchange_dir or None)
    try:
        path = os.path.join(folder, 'columna.dwxml')
        with open(path, 'w', encoding='utf-8') as handle: handle.write(patched)
        if exchange_dir:
            # El motor corre como otro usuario (Debian): necesita poder entrar a la carpeta y leer el archivo.
            os.chmod(folder, 0o755)
            os.chmod(path, 0o644)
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


def read_rigorous(unit, stages):
    """Cargas (en valor absoluto, kW) y perfil de temperatura por etapa de la columna rigurosa."""
    props = unit.get('properties', {})
    profile = [_float(props, f'Stage_Temperature_{i}', f'la temperatura de la etapa {i}') for i in range(1, stages + 1)]
    return {'condenser_duty_kW': abs(_float(props, 'Condenser Duty', 'la carga del condensador')),
            'reboiler_duty_kW': abs(_float(props, 'Reboiler Duty', 'la carga del reboiler')),
            'stage_temperatures_C': profile, 'stages': stages}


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
