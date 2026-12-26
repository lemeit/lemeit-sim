"""Cristalizador por enfriamiento (SimProX Online 0.81.0).

Usa la operación Crystallizer de DWSIM 10.2.15 (dwsim-mcp: type=Crystallizer, probada con el motor real; ver docs/soluciones-salinas.md).
El equipo es un balance de masa con la curva de solubilidad que se le da: la salida 1 son los cristales del soluto, la salida 2 las
aguas madres saturadas a la temperatura de operación. DWSIM describe la solubilidad como Csat [g/g de solvente] = A + B·(T − 298,15) + C·(T − 298,15)²,
con T en K. SimProX pide la curva como puntos (temperatura, g de soluto cada 100 g de solvente), como se lee en un gráfico de
solubilidad, y la ajusta por mínimos cuadrados con ese polinomio de segundo grado.

Además calcula, con la misma curva, la temperatura de saturación de la alimentación (la temperatura a la que la solución empieza a cristalizar
al enfriarse), que es lo que piden los problemas de cristalización.
"""
import math

KIND = 'Crystallizer'
T_REF_K = 298.15
MODE_COOLING = 0
MAX_FIT_ERROR_PCT = 5.0


class CrystallizerError(ValueError):
    pass


def is_crystallizer(node):
    return isinstance(node, dict) and node.get('type') == KIND


def _num(value, label, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise CrystallizerError(f'{label}: ingresá un número entre {low:g} y {high:g}.')
    return float(value)


def points(node):
    """Puntos de la curva ordenados por temperatura: [(T_C, g de soluto cada 100 g de solvente)]."""
    raw = node.get('solubility')
    name = node.get('name', 'Cristalizador')
    if not isinstance(raw, list) or len(raw) < 3:
        raise CrystallizerError(f'{name}: cargá al menos 3 puntos de la curva de solubilidad (temperatura y g de soluto cada 100 g de solvente).')
    if len(raw) > 30: raise CrystallizerError(f'{name}: la curva de solubilidad admite hasta 30 puntos.')
    result = []
    for index, item in enumerate(raw, 1):
        if not isinstance(item, dict): raise CrystallizerError(f'{name}: el punto {index} de la curva es inválido.')
        t = _num(item.get('T_C'), f'{name}: temperatura del punto {index} (°C)', -50, 300)
        s = _num(item.get('g_per_100g'), f'{name}: solubilidad del punto {index} (g cada 100 g de solvente)', 0.000001, 100000)
        result.append((t, s))
    result.sort()
    if len({t for t, _ in result}) != len(result): raise CrystallizerError(f'{name}: la curva tiene dos puntos con la misma temperatura.')
    return result


def validate_crystallizer(node, name, compounds):
    solute, solvent = node.get('solute'), node.get('solvent', 'Water')
    if solute not in compounds: raise CrystallizerError(f'{name}: elegí el soluto entre los compuestos del proceso.')
    if solvent not in compounds: raise CrystallizerError(f'{name}: elegí el solvente entre los compuestos del proceso.')
    if solute == solvent: raise CrystallizerError(f'{name}: el soluto y el solvente deben ser distintos.')
    _num(node.get('temperature_C'), f'{name}: temperatura de operación (°C)', -50, 300)
    pts = points(node)
    fit = fit_curve(pts)
    if fit['max_error_pct'] > MAX_FIT_ERROR_PCT:
        raise CrystallizerError(f'{name}: un polinomio de segundo grado no representa bien esta curva (error de {fit["max_error_pct"]:.1f} %). Cargá puntos de un tramo más corto de temperatura.')
    low, high = pts[0][0], pts[-1][0]
    if not low <= node['temperature_C'] <= high:
        raise CrystallizerError(f'{name}: la temperatura de operación ({node["temperature_C"]:g} °C) está fuera de la curva cargada ({low:g} a {high:g} °C).')


def _solve3(matrix, rhs):
    n = 3
    a = [row[:] + [rhs[i]] for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(a[r][col]))
        if abs(a[pivot][col]) < 1e-12: raise CrystallizerError('No se pudo ajustar la curva de solubilidad: los puntos son casi iguales.')
        a[col], a[pivot] = a[pivot], a[col]
        for r in range(col + 1, n):
            f = a[r][col] / a[col][col]
            for c in range(col, n + 1): a[r][c] -= f * a[col][c]
    x = [0.0] * n
    for r in range(n - 1, -1, -1):
        x[r] = (a[r][n] - sum(a[r][c] * x[c] for c in range(r + 1, n))) / a[r][r]
    return x


def fit_curve(pts):
    """Ajusta Csat [g/g] = A + B·dT + C·dT², dT = T − 298,15 K. Devuelve coeficientes y el error relativo máximo."""
    xs = [t + 273.15 - T_REF_K for t, _ in pts]
    ys = [s / 100.0 for _, s in pts]
    m = [[sum(x ** (i + j) for x in xs) for j in range(3)] for i in range(3)]
    r = [sum(y * x ** i for x, y in zip(xs, ys)) for i in range(3)]
    a, b, c = _solve3(m, r)
    errors = [abs(a + b * x + c * x * x - y) / y * 100 for x, y in zip(xs, ys)]
    return {'A': a, 'B': b, 'C': c, 'max_error_pct': max(errors)}


def csat(coeffs, t_celsius):
    x = t_celsius + 273.15 - T_REF_K
    return coeffs['A'] + coeffs['B'] * x + coeffs['C'] * x * x


def properties(node):
    """Propiedades del equipo en DWSIM (nombres del XML, verificados con el motor)."""
    fit = fit_curve(points(node))
    return {'Mode': MODE_COOLING, 'SoluteCompound': node['solute'], 'SolventCompound': node.get('solvent', 'Water'),
            'OperatingT_K': node['temperature_C'] + 273.15, 'Sol_A': fit['A'], 'Sol_B': fit['B'], 'Sol_C': fit['C'], 'EvaporationFraction': 0}


def saturation_temperature(node, feed_solute_per_solvent):
    """Temperatura (°C) a la que la solución de la alimentación queda saturada, o None si no está dentro de la curva cargada."""
    pts = points(node)
    fit = fit_curve(pts)
    low, high = pts[0][0], pts[-1][0]
    f = lambda t: csat(fit, t) - feed_solute_per_solvent
    if f(low) > 0 or f(high) < 0: return None
    for _ in range(80):
        mid = (low + high) / 2
        if f(mid) < 0: low = mid
        else: high = mid
    return (low + high) / 2


def reference_name(node):
    """Corriente interna de solvente puro a la temperatura de operación; sirve para referir la entalpía de los cristales."""
    return f"{node['name']} · solvente de referencia"


def crystal_state(node, liquor, reference):
    """Entalpía y entropía específicas de los cristales, referidas a las mismas bases que las soluciones.

    DWSIM informa el sólido puro con una base propia (varios miles de kJ/kg, como un vapor), incompatible con las soluciones, y el balance de
    energía del cristalizador salía con signo cambiado. Acá el soluto se toma con la propiedad que tiene disuelto en las aguas madres a la
    temperatura de operación: h = (h_aguas madres − w_solvente·h_solvente) / w_soluto, sin calor de cristalización ni de mezcla (el
    enunciado no lo da). Devuelve None si el motor no informó alguna de las propiedades."""
    solute, solvent = node['solute'], node.get('solvent', 'Water')
    mix = next((p for p in liquor.get('phases', []) if p.get('name') == 'Mixture'), (liquor.get('phases') or [None])[0])
    ref = (reference.get('phases') or [None])[0] if reference else None
    if not mix or not ref: return None
    w_s = (mix.get('compounds', {}).get(solute) or {}).get('mass_fraction')
    w_w = (mix.get('compounds', {}).get(solvent) or {}).get('mass_fraction')
    if not isinstance(w_s, (int, float)) or not isinstance(w_w, (int, float)) or w_s <= 1e-9: return None
    result = {}
    for key in ('enthalpy_kJ_kg', 'entropy_kJ_kgK'):
        a, b = mix.get(key), ref.get(key)
        if not isinstance(a, (int, float)) or not isinstance(b, (int, float)): return None
        result[key] = (a - w_w * b) / w_s
    return result


def _mass(stream, compound):
    total = stream['mass_flow_kg_s']
    phases = stream.get('phases') or []
    mix = next((p for p in phases if p.get('name') == 'Mixture'), phases[0] if phases else None)
    fraction = 0.0
    if mix: fraction = (mix.get('compounds', {}).get(compound) or {}).get('mass_fraction') or 0.0
    return total * fraction


def summary(node, feed, crystals, liquor):
    """Resultado del equipo: cristales, aguas madres y temperatura de saturación de la alimentación."""
    solute, solvent = node['solute'], node.get('solvent', 'Water')
    pts = points(node)
    fit = fit_curve(pts)
    solute_in, solvent_in = _mass(feed, solute), _mass(feed, solvent)
    solute_crystals, solute_liquor = _mass(crystals, solute), _mass(liquor, solute)
    solvent_liquor = _mass(liquor, solvent)
    if solute_in <= 0 or solvent_in <= 0:
        raise CrystallizerError(f'{node["name"]}: la alimentación necesita soluto y solvente.')
    if abs(solute_crystals + solute_liquor - solute_in) > 1e-6 * max(feed['mass_flow_kg_s'], 1e-12):
        raise CrystallizerError(f'{node["name"]}: el balance del soluto no cierra con el resultado del motor.')
    saturated = csat(fit, node['temperature_C'])
    liquor_conc = solute_liquor / solvent_liquor if solvent_liquor > 0 else float('nan')
    ratio = solute_in / solvent_in
    return {'solute': solute, 'solvent': solvent, 'temperature_C': node['temperature_C'],
            'crystals_kg_s': crystals['mass_flow_kg_s'], 'liquor_kg_s': liquor['mass_flow_kg_s'],
            'solute_in_kg_s': solute_in, 'solute_crystals_kg_s': solute_crystals, 'solute_liquor_kg_s': solute_liquor,
            'yield_pct': solute_crystals / solute_in * 100,
            'feed_g_per_100g': ratio * 100, 'liquor_g_per_100g': liquor_conc * 100, 'solubility_g_per_100g': saturated * 100,
            'feed_temperature_C': (feed['temperature_K'] - 273.15) if feed.get('temperature_K') is not None else None,
            'saturation_temperature_C': saturation_temperature(node, ratio), 'curve_error_pct': fit['max_error_pct'],
            'coefficients': {'A': fit['A'], 'B': fit['B'], 'C': fit['C']}}
