/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Reactores cinéticos CSTR y PFR (0.64): ficha, revisión previa y tarjeta de resultados.
 * El gateway (reactor.py) completa la reacción de ley de potencias en el XML de DWSIM; el editor solo pide los datos.
 * Velocidad: r = A·exp(−Ea/RT)·ΠCᵢ^nᵢ, con C en mol/m³ y r en mol/(m³·s).
 */
'use strict';

const SimKinetic = (() => {
  const isKinetic = node => node?.type === 'CSTR' || node?.type === 'PFR';
  const PHASES = [['Liquid', 'Líquido'], ['Mixture', 'Mezcla']];
  const MODES = [['isothermal', 'Isotérmico (sale a la temperatura de entrada)'], ['adiabatic', 'Adiabático (DWSIM calcula la temperatura)'], ['temperature', 'Temperatura de salida especificada']];
  const number = (value, digits = 4) => Number.isFinite(value) ? value.toLocaleString('es-AR', {maximumFractionDigits: digits}) : '—';

  function defaults(compounds, type = 'CSTR') {
    const base = {outlet_C: 50, thermal_mode: 'isothermal', phase: 'Liquid', base_compound: compounds[0] || '', A: 0.001, Ea_kJ_mol: 0,
      stoichiometry: Object.fromEntries(compounds.map(c => [c, 0])), orders: Object.fromEntries(compounds.map(c => [c, 0]))};
    return type === 'PFR' ? {...base, length_m: 5, diameter_m: 0.5, tubes: 1} : {...base, volume_m3: 1};
  }

  // Completa lo que falte (por ejemplo, un diagrama antiguo que solo dibujaba el reactor).
  function ensure(node, compounds) {
    const base = defaults(compounds, node.type);
    for (const [key, value] of Object.entries(base)) if (node[key] === undefined) node[key] = value;
    node.stoichiometry = {...base.stoichiometry, ...node.stoichiometry};
    node.orders = {...base.orders, ...node.orders};
    if (!compounds.includes(node.base_compound)) node.base_compound = compounds[0] || '';
    if (!['Liquid', 'Mixture'].includes(node.phase)) node.phase = 'Liquid';
  }

  function inspector(node, graph) {
    ensure(node, graph.compounds);
    const pfr = node.type === 'PFR';
    let html = `<p class="inspector-description">${pfr ? 'Reactor tubular de flujo pistón: la conversión crece a lo largo del tubo.' : 'Reactor de tanque agitado continuo: la composición es uniforme y es la de la salida.'} La velocidad sigue una ley de potencias con Arrhenius, r = A·e<sup>−Ea/RT</sup>·ΠCᵢ<sup>nᵢ</sup>, con C en mol/m³ y r en mol/(m³·s). Una alimentación y una salida; el motor calcula la conversión.</p>`;
    html += '<p class="inspector-section">REACCIÓN</p>';
    html += selectField('base_compound', 'Reactivo base', graph.compounds.map(c => [c, c]), node.base_compound);
    html += selectField('phase', 'Fase de reacción', PHASES, node.phase);
    html += '<p class="mini">Estequiometría molar: reactivos negativos, productos positivos y 0 para inertes.</p>';
    for (const c of graph.compounds) html += field(`stoich:${c}`, c, 'mol/mol', node.stoichiometry?.[c] ?? 0);
    html += '<p class="inspector-section">CINÉTICA</p><p class="mini">Orden de reacción de cada compuesto en la ley de velocidad (0 si no interviene; el agua en exceso suele ir en 0).</p>';
    for (const c of graph.compounds) html += field(`order:${c}`, `Orden de ${c}`, '', node.orders?.[c] ?? 0);
    html += field('A', 'Factor preexponencial A', 'según el orden global', node.A, {min: 0});
    html += field('Ea_kJ_mol', 'Energía de activación Ea', 'kJ/mol', node.Ea_kJ_mol, {min: 0});
    html += '<p class="mini">Con orden global 1, A tiene unidades de 1/s y es la constante k a temperatura infinita. Con Ea = 0, k = A.</p>';
    html += '<p class="inspector-section">' + (pfr ? 'GEOMETRÍA' : 'VOLUMEN') + '</p>';
    if (pfr) html += field('length_m', 'Longitud del tubo', 'm', node.length_m, {min: 0.001}) + field('diameter_m', 'Diámetro interno', 'm', node.diameter_m, {min: 0.001}) + field('tubes', 'Cantidad de tubos en paralelo', '', node.tubes, {min: 1}) +
      `<p class="mini">Volumen total: ${number(Math.PI / 4 * node.diameter_m ** 2 * node.length_m * node.tubes, 4)} m³.</p>`;
    else html += field('volume_m3', 'Volumen de reacción', 'm³', node.volume_m3, {min: 0.000001});
    html += '<p class="inspector-section">OPERACIÓN TÉRMICA</p>';
    html += selectField('thermal_mode', 'Modo térmico', MODES, node.thermal_mode || 'isothermal');
    if (node.thermal_mode === 'temperature') html += streamField(node, 'outlet_C');
    html += '<p class="mini">El calor intercambiado se calcula y se informa en los resultados; no hace falta conectar corrientes de energía.</p>';
    return html;
  }

  // Mismos límites que reactor.validate_kinetic() en el gateway.
  function issues(node, compounds) {
    const out = [], valid = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
    if (!compounds.includes(node.base_compound)) out.push('seleccioná el reactivo base.');
    if (!['Liquid', 'Mixture'].includes(node.phase)) out.push('el reactor cinético admite reacción en fase líquida o mezcla.');
    const stoich = node.stoichiometry && typeof node.stoichiometry === 'object' ? node.stoichiometry : {};
    const values = Object.values(stoich);
    if (!values.some(v => typeof v === 'number' && v < 0) || !values.some(v => typeof v === 'number' && v > 0)) out.push('completá la estequiometría con reactivos negativos y productos positivos.');
    else if (!(stoich[node.base_compound] < 0)) out.push('el reactivo base debe tener coeficiente negativo.');
    const orders = node.orders && typeof node.orders === 'object' ? node.orders : {};
    if (Object.values(orders).some(v => !valid(v, -5, 5))) out.push('los órdenes de reacción deben estar entre −5 y 5.');
    else if (!Object.entries(stoich).some(([c, v]) => v < 0 && orders[c])) out.push('algún reactivo debe tener un orden de reacción distinto de cero.');
    if (!valid(node.A, 1e-30, 1e30)) out.push('especificá el factor preexponencial A (positivo).');
    if (!valid(node.Ea_kJ_mol, 0, 1000)) out.push('especificá la energía de activación en kJ/mol (entre 0 y 1000).');
    if (node.type === 'CSTR') { if (!valid(node.volume_m3, 1e-6, 1e6)) out.push('especificá el volumen en m³.'); }
    else {
      if (!valid(node.length_m, 1e-3, 1e5)) out.push('especificá la longitud del tubo en m.');
      if (!valid(node.diameter_m, 1e-3, 100)) out.push('especificá el diámetro del tubo en m.');
      if (!Number.isInteger(node.tubes) || node.tubes < 1 || node.tubes > 10000) out.push('la cantidad de tubos debe ser un entero entre 1 y 10000.');
    }
    if (!['isothermal', 'adiabatic', 'temperature'].includes(node.thermal_mode || 'isothermal')) out.push('el modo térmico es inválido.');
    if (node.thermal_mode === 'temperature' && !valid(node.outlet_C, -273.14, 3000)) out.push('especificá la temperatura de salida en °C.');
    return out;
  }

  function resultsHtml(graph, result) {
    return graph.nodes.filter(isKinetic).map(node => {
      const k = result?.equipment?.[node.id]?.kinetic;
      if (!k) return '';
      const row = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? ' ' + unit : ''}</dd></div>`;
      const first = Object.entries(node.orders || {}).filter(([c]) => node.stoichiometry?.[c] < 0 && node.orders[c]).length === 1 && Object.entries(node.orders).reduce((s, [, v]) => s + (v || 0), 0) === 1;
      const hint = first ? `<p class="mini">Orden global 1: con k = A·e<sup>−Ea/RT</sup>, un CSTR da X = kτ/(1+kτ) y un PFR X = 1 − e<sup>−kτ</sup>.</p>` : '';
      return `<article class="results-card" data-kinetic-results><h3>${esc(node.name)} · reactor ${node.type === 'PFR' ? 'tubular (PFR)' : 'de tanque agitado (CSTR)'}</h3><dl>` +
        row(`Conversión de ${esc(k.base_compound)}`, number(k.conversion * 100, 2), '%') + row('Tiempo de residencia τ', number(k.residence_time_s, 1), 's') +
        row('Volumen', number(k.volume_m3, 4), 'm³') + row('Calor aportado al fluido', number(k.heat_kW, 3), 'kW') + row('Temperatura de salida', number(k.outlet_C, 2), '°C') + `</dl>${hint}</article>`;
    }).join('');
  }

  return Object.freeze({isKinetic, defaults, ensure, inspector, issues, resultsHtml});
})();
