/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Evaporador de simple efecto (0.76.0): ficha, revisión previa y tarjeta de resultados.
 * 0.77.0: modo «agua evaporada», sólidos disueltos en las corrientes y dilución en el mezclador
 * (una alimentación elegida, por lo general agua, ajusta su caudal para llegar a la concentración de salida).
 * 0.78.1: temperatura de ebullición del agua a la presión elegida en la ficha y aviso cuando no sale vapor.
 * El gateway (evaporator.py) lo arma con equipos nativos de DWSIM: válvula a la presión de operación,
 * calentador y recipiente flash. Puerto 1: vapor. Puerto 2: concentrado.
 */
'use strict';

const SimEvaporator = (() => {
  const isEvaporator = node => node?.type === 'Evaporator';
  const MODES = [['concentration', 'Concentración final del concentrado'], ['evaporated', 'Agua evaporada'], ['duty', 'Calor entregado'], ['temperature', 'Temperatura de operación']];
  const SIMPLE_MODES = ['concentration', 'evaporated'];
  // Solutos no volátiles de los fluidos tipo y de los ejercicios de soluciones: con agua, las corrientes muestran los sólidos disueltos.
  const SOLUTES = ['Salt', 'Sodium Chloride', 'Sucrose', 'Glucose', 'Fructose', 'Potassium Chloride', 'Calcium Chloride', 'Sodium Sulfate', 'Potassium Nitrate'];
  const number = (value, digits = 4) => Number.isFinite(value) ? value.toLocaleString('es-AR', {maximumFractionDigits: digits}) : '—';
  const mode = node => node.calc_mode || 'concentration';

  // Temperatura de saturación del agua pura, IAPWS-IF97 región 4 (la misma ecuación que evaporator.py), en °C.
  function waterBoilingC(pressure_kPa) {
    const p = pressure_kPa * 1000;
    if (!(p >= 611.213 && p <= 22.064e6)) return null;
    const n = [0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7,
      0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3];
    const beta = (p / 1e6) ** 0.25, e = beta ** 2 + n[2] * beta + n[5], f = n[0] * beta ** 2 + n[3] * beta + n[6], g = n[1] * beta ** 2 + n[4] * beta + n[7];
    const d = 2 * g / (-f - Math.sqrt(f ** 2 - 4 * e * g));
    return (n[9] + d - Math.sqrt((n[9] + d) ** 2 - 4 * (n[8] + n[9] * d))) / 2 - 273.15;
  }

  function defaults() {
    return {pressure_kPa: 101.325, calc_mode: 'concentration', concentrate_pct: 50};
  }

  function ensure(node) {
    for (const [key, value] of Object.entries(defaults())) if (node[key] === undefined) node[key] = value;
    // Al cambiar de modo en Avanzado se propone un valor de partida razonable.
    if (mode(node) === 'evaporated' && node.evaporated_kg_s === undefined) node.evaporated_kg_s = 0.5;
    if (mode(node) === 'duty' && node.duty_kW === undefined) node.duty_kW = 1000;
    if (mode(node) === 'temperature' && node.outlet_C === undefined) node.outlet_C = 100;
  }

  // En Simple se fija la concentración final o el agua evaporada; calor y temperatura son modos de Avanzado.
  const usesAdvanced = node => isEvaporator(node) && !SIMPLE_MODES.includes(mode(node));

  function inspector(node, graph, {advanced, advancedNote}) {
    ensure(node);
    let html = '<p class="inspector-description">Evaporador de simple efecto: calienta una solución a la presión de operación y separa el vapor de agua del concentrado. Puerto 1: vapor. Puerto 2: concentrado. Los sólidos disueltos son todo lo que no es agua.</p>';
    if (!graph.compounds.includes('Water')) html += '<p class="mini">Agregá agua (Water) a los compuestos: el evaporador concentra soluciones acuosas.</p>';
    html += field('pressure_kPa', 'Presión de operación', 'kPa abs', node.pressure_kPa, {min: 0.7});
    const boiling = waterBoilingC(node.pressure_kPa);
    if (boiling !== null) html += `<p class="mini" data-water-boiling>A esta presión el agua pura hierve a <strong>${number(boiling, 2)} °C</strong>; la solución, un poco más.</p>`;
    html += '<p class="mini">Al vacío (menos de 101,325 kPa) la solución hierve a menor temperatura. La alimentación debe llegar con una presión mayor o igual.</p>';
    if (advanced) html += selectField('calc_mode', 'Qué se especifica', MODES, mode(node));
    else if (!usesAdvanced(node)) html += selectField('calc_mode', 'Qué se especifica', MODES.filter(([value]) => SIMPLE_MODES.includes(value)), mode(node));
    if (!advanced && usesAdvanced(node)) html += advancedNote();
    else if (mode(node) === 'evaporated') html += field('evaporated_kg_s', 'Agua evaporada', 'kg/s', node.evaporated_kg_s, {min: 0.000001});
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
    } else if (m === 'evaporated') { if (!valid(node.evaporated_kg_s, 0.000001, 1000000)) out.push('especificá el agua evaporada en kg/s.'); }
    else if (m === 'duty') { if (!valid(node.duty_kW, 0.000001, 1000000)) out.push('especificá el calor entregado en kW.'); }
    else if (!valid(node.outlet_C, 1, 370)) out.push('especificá la temperatura de operación en °C (entre 1 y 370).');
    return out;
  }

  // Aviso de resultado: con temperatura o calor fijados, la solución puede no llegar a hervir y no sale vapor.
  function warnings(graph, result) {
    return (graph?.nodes || []).filter(isEvaporator).flatMap(node => {
      const e = result?.equipment?.[node.id]?.evaporator;
      if (!e || !(e.vapor_kg_s < 1e-9)) return [];
      const boiling = Number.isFinite(e.water_boiling_C) ? `el agua pura hierve a ${number(e.water_boiling_C, 2)} °C a esa presión y la solución, un poco más` : 'la solución no llega a su temperatura de ebullición';
      const hint = mode(node) === 'temperature' ? 'Subí la temperatura de operación por encima de la de ebullición o bajá la presión.'
        : mode(node) === 'duty' ? 'Aumentá el calor entregado o bajá la presión.' : 'Revisá la presión y lo que se especifica.';
      return [{id: node.id, name: node.name, type: node.type, kind: 'no_boiling', title: 'El evaporador no evapora',
        message: `A ${number(e.temperature_C, 2)} °C y ${number(e.pressure_kPa, 3)} kPa la solución de «${node.name}» no hierve: ${boiling}. No sale vapor y el concentrado sale igual que la alimentación.`, hint}];
    });
  }

  const isDiluting = node => node?.type === 'Mixer' && !!node.dilute_with;
  const feedsOf = (node, graph) => graph.edges.filter(e => e.to === node.id).map(e => graph.nodes.find(n => n.id === e.from))
    .filter(n => n?.type === 'MaterialStream' && !graph.edges.some(e => e.to === n.id));

  // Sólidos disueltos = todo lo que no es agua. Se muestran en proyectos acuosos con soluto no volátil,
  // con evaporador o con dilución: en una mezcla de agua y etanol el «resto» no son sólidos.
  function showsSolids(graph) {
    const others = graph.compounds.filter(c => c !== 'Water');
    if (!graph.compounds.includes('Water') || !others.length) return false;
    return others.every(c => SOLUTES.includes(c)) || graph.nodes.some(n => isEvaporator(n) || isDiluting(n));
  }

  function solidsPct(graph, stream) {
    if (!showsSolids(graph)) return null;
    const mixture = stream?.phases?.find(p => p.name === 'Mixture') || stream?.phases?.[0];
    const water = mixture?.compounds?.Water?.mass_fraction;
    return Number.isFinite(water) ? (1 - water) * 100 : null;
  }

  function dilutionInspector(node, graph) {
    const feeds = feedsOf(node, graph);
    if (!feeds.length && !node.dilute_with) return '';
    if (node.dilute_with && node.dilute_pct === undefined) node.dilute_pct = 10;
    let html = '<p class="inspector-section">DILUCIÓN</p>';
    html += selectField('dilute_with', 'Agua de dilución', [['', 'Sin dilución: caudales fijos'], ...feeds.map(n => [n.id, n.name])], node.dilute_with || '');
    if (!node.dilute_with) return html + '<p class="mini">Elegí la alimentación de agua para fijar la concentración de salida; SimProX calcula cuánta agua hace falta.</p>';
    html += field('dilute_pct', 'Concentración de salida de sólidos', '% másico', node.dilute_pct, {min: 0.01});
    return html + '<p class="mini">El caudal del agua de dilución se despeja del balance de sólidos: ṁ<sub>agua</sub> = (S − x·M) / (x − x<sub>agua</sub>). El valor escrito en esa corriente es solo el de partida.</p>';
  }

  function dilutionIssues(node, graph) {
    if (!isDiluting(node)) return [];
    const out = [], feeds = feedsOf(node, graph);
    if (!feeds.some(n => n.id === node.dilute_with)) out.push('el agua de dilución debe ser una alimentación conectada a este mezclador.');
    if (graph.edges.filter(e => e.to === node.id).length < 2) out.push('para diluir hace falta otra entrada además del agua de dilución.');
    if (!graph.compounds.includes('Water') || graph.compounds.length < 2) out.push('la dilución necesita agua (Water) y un soluto en los compuestos.');
    if (!(typeof node.dilute_pct === 'number' && node.dilute_pct >= 0.01 && node.dilute_pct <= 99.9)) out.push('especificá la concentración de salida de sólidos en % (entre 0,01 y 99,9).');
    return out;
  }

  // Nota para la corriente cuyo caudal calcula un mezclador que diluye.
  function diluentNote(stream, graph) {
    const mixer = graph.nodes.find(n => isDiluting(n) && n.dilute_with === stream.id);
    return mixer ? `<p class="mini" data-diluent-note>El caudal de esta corriente lo calcula ${esc(mixer.name)} para diluir hasta ${number(mixer.dilute_pct, 3)} % de sólidos; el valor que escribas es solo el de partida.</p>` : '';
  }

  function resultsHtml(graph, result) {
    const row = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? ' ' + unit : ''}</dd></div>`;
    const dilutions = graph.nodes.filter(isDiluting).map(node => {
      const d = result?.equipment?.[node.id]?.dilution;
      if (!d) return '';
      const water = graph.nodes.find(n => n.id === d.diluent_id);
      return `<article class="results-card" data-dilution-results><h3>${esc(node.name)} · dilución</h3><dl>` +
        row('Agua de dilución' + (water ? ' (' + esc(water.name) + ')' : ''), number(d.water_kg_s, 5), 'kg/s') +
        row('Sólidos a la salida', number(d.outlet_solids_pct, 3), '%') +
        '</dl><p class="mini">Balance de sólidos: lo que traen las entradas sale diluido en más agua; el caudal del agua lo calculó SimProX.</p></article>';
    }).join('');
    return graph.nodes.filter(isEvaporator).map(node => {
      const e = result?.equipment?.[node.id]?.evaporator;
      if (!e) return '';
      const rise = Number.isFinite(e.boiling_point_rise_K) ? row('Elevación del punto de ebullición', number(e.boiling_point_rise_K, 2), 'K') : '';
      return `<article class="results-card" data-evaporator-results><h3>${esc(node.name)} · evaporador</h3><dl>` +
        row('Presión de operación', number(e.pressure_kPa, 3), 'kPa') + row('Temperatura de operación', number(e.temperature_C, 2), '°C') +
        row('Agua pura hierve a', number(e.water_boiling_C, 2), '°C') + rise +
        row('Vapor producido', number(e.vapor_kg_s, 4), 'kg/s') + row('Concentrado', number(e.concentrate_kg_s, 4), 'kg/s') +
        row('Sólidos en la alimentación', number(e.feed_solids_pct, 3), '%') + row('Sólidos en el concentrado', number(e.concentrate_solids_pct, 3), '%') +
        row('Calor entregado', number(e.heat_kW, 1), 'kW') +
        `</dl><p class="mini">Balance de sólidos: ṁ<sub>F</sub>·x<sub>F</sub> = ṁ<sub>C</sub>·x<sub>C</sub>; el vapor es agua. La temperatura de ebullición del agua pura sale de IAPWS-IF97 a la misma presión.</p>` +
        // Vapor y concentrado salen en equilibrio del mismo recipiente (0.78.1): el vapor queda recalentado tanto como la elevación.
        (Number.isFinite(e.boiling_point_rise_K) && e.boiling_point_rise_K > 0.005 ? `<p class="mini" data-vapor-superheat>Vapor y concentrado salen en equilibrio, a la misma temperatura y presión. Por eso el vapor sale recalentado ${number(e.boiling_point_rise_K, 2)} K respecto del vapor saturado de agua pura a esa presión.</p>` : '') + '</article>';
    }).join('') + dilutions;
  }

  return Object.freeze({isEvaporator, isDiluting, waterBoilingC, warnings, defaults, ensure, usesAdvanced, inspector, issues, resultsHtml,
    showsSolids, solidsPct, dilutionInspector, dilutionIssues, diluentNote});
})();
