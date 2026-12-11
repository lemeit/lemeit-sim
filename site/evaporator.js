/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Evaporador de simple efecto (0.76.0): ficha, revisión previa y tarjeta de resultados.
 * El gateway (evaporator.py) lo arma con equipos nativos de DWSIM: válvula a la presión de operación,
 * calentador y recipiente flash. Puerto 1: vapor. Puerto 2: concentrado.
 */
'use strict';

const SimEvaporator = (() => {
  const isEvaporator = node => node?.type === 'Evaporator';
  const MODES = [['concentration', 'Concentración final del concentrado'], ['duty', 'Calor entregado'], ['temperature', 'Temperatura de operación']];
  const number = (value, digits = 4) => Number.isFinite(value) ? value.toLocaleString('es-AR', {maximumFractionDigits: digits}) : '—';
  const mode = node => node.calc_mode || 'concentration';

  function defaults() {
    return {pressure_kPa: 101.325, calc_mode: 'concentration', concentrate_pct: 50};
  }

  function ensure(node) {
    for (const [key, value] of Object.entries(defaults())) if (node[key] === undefined) node[key] = value;
    // Al cambiar de modo en Avanzado se propone un valor de partida razonable.
    if (mode(node) === 'duty' && node.duty_kW === undefined) node.duty_kW = 1000;
    if (mode(node) === 'temperature' && node.outlet_C === undefined) node.outlet_C = 100;
  }

  // En Simple solo se fija la concentración final; calor y temperatura son modos de Avanzado.
  const usesAdvanced = node => isEvaporator(node) && mode(node) !== 'concentration';

  function inspector(node, graph, {advanced, advancedNote}) {
    ensure(node);
    let html = '<p class="inspector-description">Evaporador de simple efecto: calienta una solución a la presión de operación y separa el vapor de agua del concentrado. Puerto 1: vapor. Puerto 2: concentrado. Los sólidos disueltos son todo lo que no es agua.</p>';
    if (!graph.compounds.includes('Water')) html += '<p class="mini">Agregá agua (Water) a los compuestos: el evaporador concentra soluciones acuosas.</p>';
    html += field('pressure_kPa', 'Presión de operación', 'kPa abs', node.pressure_kPa, {min: 0.7});
    html += '<p class="mini">Al vacío (menos de 101,325 kPa) la solución hierve a menor temperatura. La alimentación debe llegar con una presión mayor o igual.</p>';
    if (advanced) html += selectField('calc_mode', 'Qué se especifica', MODES, mode(node));
    if (!advanced && usesAdvanced(node)) html += advancedNote();
    else if (mode(node) === 'concentration') html += field('concentrate_pct', 'Concentración final de sólidos', '% másico', node.concentrate_pct, {min: 0.01});
    else if (mode(node) === 'duty') html += field('duty_kW', 'Calor entregado', 'kW', node.duty_kW, {min: 0.000001});
    else html += field('outlet_C', 'Temperatura de operación', '°C', node.outlet_C, {min: 1});
    html += '<p class="mini">El calor necesario se calcula y se informa en los resultados; no hace falta conectar una corriente de energía.</p>';
    return html;
  }

  // Mismos límites que evaporator.validate_evaporator() en el gateway.
  function issues(node, compounds) {
    const out = [], valid = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
    if (!compounds.includes('Water')) out.push('el evaporador concentra soluciones acuosas; agregá agua (Water) a los compuestos.');
    if (!valid(node.pressure_kPa, 0.7, 20000)) out.push('especificá la presión de operación en kPa (entre 0,7 y 20000).');
    const m = mode(node);
    if (!MODES.some(([value]) => value === m)) out.push('el modo de cálculo es inválido.');
    else if (m === 'concentration') {
      if (compounds.length < 2) out.push('para fijar la concentración final hace falta un soluto además del agua.');
      if (!valid(node.concentrate_pct, 0.01, 99.9)) out.push('especificá la concentración final de sólidos en % (entre 0,01 y 99,9).');
    } else if (m === 'duty') { if (!valid(node.duty_kW, 0.000001, 1000000)) out.push('especificá el calor entregado en kW.'); }
    else if (!valid(node.outlet_C, 1, 370)) out.push('especificá la temperatura de operación en °C (entre 1 y 370).');
    return out;
  }

  function resultsHtml(graph, result) {
    return graph.nodes.filter(isEvaporator).map(node => {
      const e = result?.equipment?.[node.id]?.evaporator;
      if (!e) return '';
      const row = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? ' ' + unit : ''}</dd></div>`;
      const rise = Number.isFinite(e.boiling_point_rise_K) ? row('Elevación del punto de ebullición', number(e.boiling_point_rise_K, 2), 'K') : '';
      return `<article class="results-card" data-evaporator-results><h3>${esc(node.name)} · evaporador</h3><dl>` +
        row('Presión de operación', number(e.pressure_kPa, 3), 'kPa') + row('Temperatura de operación', number(e.temperature_C, 2), '°C') +
        row('Agua pura hierve a', number(e.water_boiling_C, 2), '°C') + rise +
        row('Vapor producido', number(e.vapor_kg_s, 4), 'kg/s') + row('Concentrado', number(e.concentrate_kg_s, 4), 'kg/s') +
        row('Sólidos en la alimentación', number(e.feed_solids_pct, 3), '%') + row('Sólidos en el concentrado', number(e.concentrate_solids_pct, 3), '%') +
        row('Calor entregado', number(e.heat_kW, 1), 'kW') +
        `</dl><p class="mini">Balance de sólidos: ṁ<sub>F</sub>·x<sub>F</sub> = ṁ<sub>C</sub>·x<sub>C</sub>; el vapor es agua. La temperatura de ebullición del agua pura sale de IAPWS-IF97 a la misma presión.</p></article>`;
    }).join('');
  }

  return Object.freeze({isEvaporator, defaults, ensure, usesAdvanced, inspector, issues, resultsHtml});
})();
