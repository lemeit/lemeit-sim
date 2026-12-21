"""Separador de componentes (SimProX Online 0.80.0).

Equipo hipotético de balance de materia: una alimentación y dos salidas. Para cada compuesto se indica qué porcentaje de su caudal
másico de entrada sale por la salida 1; el resto sale por la salida 2. Es el equipo de los problemas de balance de materia
(extractores, columnas, filtros dados como «cajas negras» con recuperaciones).

El conector MCP de DWSIM no expone las especificaciones por compuesto (dwsim_unitop_set no las lista). Igual que las columnas
(column.py), se completan en el XML del flowsheet exportado y se recarga. Con DWSIM 10.2.15 (tools/probe_separador_componentes_2.py)
el motor resuelve SepSpec="PercentInletMassFlow" con el valor en porcentaje (97.7) y unidad «%». La interfaz de escritorio de DWSIM
muestra ese tipo pero no lo guarda; el XML sí lo entiende.
"""
import math
import xml.etree.ElementTree as ET

KIND = 'ComponentSeparator'
SPEC = 'PercentInletMassFlow'
UNIT = '%'


class SeparatorError(ValueError):
    pass


def is_separator(node):
    return isinstance(node, dict) and node.get('type') == KIND


def validate_separator(node, name, compounds):
    """Cada compuesto del proceso necesita su porcentaje a la salida 1, entre 0 y 100."""
    split = node.get('to_outlet1')
    if not isinstance(split, dict): raise SeparatorError(f'{name}: indicá, para cada compuesto, qué porcentaje sale por la salida 1.')
    extra = sorted(set(split) - set(compounds))
    if extra: raise SeparatorError(f'{name}: los compuestos {", ".join(extra)} no están en el proceso.')
    for compound in compounds:
        value = split.get(compound)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 <= value <= 100:
            raise SeparatorError(f'{name}: el porcentaje de {compound} que sale por la salida 1 debe estar entre 0 y 100.')


def specs(node, compounds):
    """Porcentajes en el orden de los compuestos del proceso."""
    return [(compound, float(node['to_outlet1'][compound])) for compound in compounds]


def separator_patch(node, compounds):
    """Función que reemplaza <SeparationSpecs> del equipo exportado por las especificaciones de SimProX."""
    def patch(element):
        block = element.find('SeparationSpecs')
        if block is None: raise SeparatorError('El motor no exportó las especificaciones del separador de componentes.')
        for child in list(block): block.remove(child)
        for compound, percent in specs(node, compounds):
            ET.SubElement(block, 'SeparationSpec', {'ID': compound, 'CompID': compound, 'SepSpec': SPEC, 'SpecUnit': UNIT, 'SpecValue': repr(percent)})
        stream = element.find('SpecifiedStreamIndex')
        if stream is not None: stream.text = '0'
    return patch


def apply_patches(xml_text, patches):
    """patches: {id_del_objeto_en_DWSIM: función}. Devuelve el XML modificado."""
    root = ET.fromstring(xml_text)
    pending = dict(patches)
    for element in root.iter('SimulationObject'):
        ident = element.findtext('Name')
        if ident not in pending: continue
        if not (element.findtext('Type') or '').endswith('ComponentSeparator'):
            raise SeparatorError('El motor no informó un separador de componentes donde se esperaba.')
        pending.pop(ident)(element)
    if pending: raise SeparatorError('No se encontró el separador de componentes en el proceso exportado por el motor.')
    return ET.tostring(root, encoding='unicode')


def summary(node, feed, out1, out2, compounds):
    """Reparto real por compuesto, leído de las corrientes calculadas. Falla si el motor no cumplió la especificación."""
    def flow(stream, compound): return stream['mass_flow_kg_s'] * stream['phases'][0]['compounds'][compound]['mass_fraction']
    result = {}
    for compound, percent in specs(node, compounds):
        entering, first, second = flow(feed, compound), flow(out1, compound), flow(out2, compound)
        scale = max(feed['mass_flow_kg_s'], 1e-12)
        if abs(first - entering * percent / 100) > 1e-6 * scale or abs(second - entering * (1 - percent / 100)) > 1e-6 * scale:
            raise SeparatorError(f'{node["name"]}: el motor no respetó el reparto pedido para {compound}.')
        result[compound] = {'percent_outlet1': percent, 'in_kg_s': entering, 'outlet1_kg_s': first, 'outlet2_kg_s': second}
    return result


def _normal(text):
    import unicodedata
    text = unicodedata.normalize('NFKD', str(text)).encode('ascii', 'ignore').decode()
    return ''.join(ch for ch in text.casefold() if ch.isalnum())


def find_object_id(objects, name, kind_count=1):
    """Identificador del equipo en la lista del motor. Windows y Linux no devuelven el nombre igual (guiones, acentos), así que se compara el nombre exacto, luego uno normalizado y, con un único separador en el proceso, el único objeto de ese tipo."""
    for item in objects:
        if item.get('name') == name: return item['id']
    wanted = _normal(name)
    found = [item for item in objects if _normal(item.get('name', '')) == wanted]
    if len(found) == 1: return found[0]['id']
    typed = [item for item in objects if 'componentseparator' in _normal(item.get('type', '') or item.get('typename', '') or item.get('class', ''))]
    if kind_count == 1 and len(typed) == 1: return typed[0]['id']
    raise SeparatorError('No se encontró «' + name + '» en la lista de objetos del motor. Objetos informados: ' + ', '.join(repr(item.get('name')) + ' [' + str(item.get('type', '?')) + ']' for item in objects) + '.')
