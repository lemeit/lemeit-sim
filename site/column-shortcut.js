/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Columnas de destilación shortcut (0.63) y rigurosa (0.63.1): ficha, revisión previa y tarjeta de resultados.
 * El gateway (column.py) arma el XML de DWSIM (componentes clave, etapas, alimentación); el editor solo pide los datos.
 */
'use strict';

const SimColumn = (() => {
  const isShortcut = node => node?.type === 'ShortcutColumn';
  const isRigorous = node => node?.type === 'RigorousColumn';
  const isColumn = node => isShortcut(node) || isRigorous(node);
  const STRING_FIELDS = ['light_key', 'heavy_key', 'condenser_type', 'condenser_spec', 'reboiler_spec'];
  const CONDENSER_SPECS = {reflux_ratio: ['Relación de reflujo L/D', '', 0.01, 1000], distillate_mol_s: ['Caudal molar de destilado', 'mol/s', 1e-6, 1e7]};
  const REBOILER_SPECS = {bottoms_mol_s: ['Caudal molar de fondo', 'mol/s', 1e-6, 1e7], reboiler_duty_kW: ['Carga del reboiler', 'kW', 1e-6, 1e7]};
  const number = (value, digits = 4) => Number.isFinite(value) ? value.toLocaleString('es-AR', {maximumFractionDigits: digits}) : '—';

  function defaults(compounds, type = 'ShortcutColumn') {
    if (type === 'RigorousColumn') return {stages: 20, feed_stage: 10, condenser_spec: 'reflux_ratio', condenser_value: 2, reboiler_spec: 'bottoms_mol_s', reboiler_value: 1,
      condenser_pressure_kPa: 101.325, reboiler_pressure_kPa: 101.325, condenser_type: 'total', efficiency: 1, subcooling_C: 0, vapor_flow_mol_s: 0};
    return {light_key: compounds[0] || '', heavy_key: compounds[1] || '', lk_in_bottoms: 0.01, hk_in_distillate: 0.01, reflux_ratio: 2,
      condenser_pressure_kPa: 101.325, reboiler_pressure_kPa: 101.325, condenser_type: 'total'};
  }

  function clean(node, compounds) {
    if (!compounds.includes(node.light_key)) node.light_key = '';
    if (!compounds.includes(node.heavy_key)) node.heavy_key = '';
  }

  function rigorousInspector(node) {
    const specOptions = table => Object.entries(table).map(([key, [label, unit]]) => [key, label + (unit ? ' · ' + unit : '')]);
    const cond = CONDENSER_SPECS[node.condenser_spec] || CONDENSER_SPECS.reflux_ratio, reb = REBOILER_SPECS[node.reboiler_spec] || REBOILER_SPECS.bottoms_mol_s;
    let html = '<p class="inspector-description">Columna etapa por etapa: DWSIM resuelve balances de materia y energía y equilibrio líquido–vapor en cada etapa. Vos fijás la columna y dos especificaciones; el motor calcula la separación que se obtiene. Salida 1: destilado · salida 2: fondo · salida 3 (solo con condensador parcial): vapor de cabeza.</p>';
    html += '<p class="inspector-section">ETAPAS</p>';
    html += field('stages', 'Número de etapas (con condensador y reboiler)', '', node.stages, {min: 4}) + field('feed_stage', 'Etapa de alimentación (2 = primera bandeja)', '', node.feed_stage, {min: 2});
    html += '<p class="inspector-section">ESPECIFICACIÓN DEL CONDENSADOR</p>';
    html += selectField('condenser_spec', 'Se fija', specOptions(CONDENSER_SPECS), node.condenser_spec || 'reflux_ratio') + field('condenser_value', cond[0], cond[1], node.condenser_value, {min: cond[2]});
    html += '<p class="inspector-section">ESPECIFICACIÓN DEL REBOILER</p>';
    html += selectField('reboiler_spec', 'Se fija', specOptions(REBOILER_SPECS), node.reboiler_spec || 'bottoms_mol_s') + field('reboiler_value', reb[0], reb[1], node.reboiler_value, {min: reb[2]});
    const partial = node.condenser_type === 'partial';
    html += '<p class="inspector-section">CONDENSADOR Y EFICIENCIA</p>';
    html += selectField('condenser_type', 'Condensador', [['total', 'Total'], ['partial', 'Parcial (con salida de vapor)']], node.condenser_type || 'total');
    html += partial ? field('vapor_flow_mol_s', 'Caudal molar de vapor de cabeza (salida 3)', 'mol/s', node.vapor_flow_mol_s ?? 0, {min: 0})
      : field('subcooling_C', 'Subenfriamiento del destilado', '°C', node.subcooling_C ?? 0, {min: 0});
    html += field('efficiency', 'Eficiencia de etapa (Murphree, 0–1)', '', node.efficiency ?? 1, {min: 0.05});
    html += '<p class="inspector-section">PRESIONES</p>';
    html += field('condenser_pressure_kPa', 'Presión del condensador', 'kPa', node.condenser_pressure_kPa, {min: 0.1}) + field('reboiler_pressure_kPa', 'Presión del reboiler', 'kPa', node.reboiler_pressure_kPa, {min: 0.1});
    html += '<p class="mini">La presión varía linealmente entre ambos extremos. No se pueden fijar a la vez los caudales de destilado y de fondo. Las cargas térmicas se informan en los resultados.</p>';
    return html;
  }

  function inspector(node, graph, {simple = false} = {}) {
    if (isRigorous(node)) return rigorousInspector(node);
    clean(node, graph.compounds);
    const options = [['', 'Elegí…'], ...graph.compounds.map(name => [name, name])];
    let html = '<p class="inspector-description">Método corto de Fenske–Underwood–Gilliland: calcula el reflujo mínimo, las etapas mínimas y teóricas, la etapa de alimentación y las cargas del condensador y del reboiler. No resuelve etapa por etapa. Salida 1: destilado · salida 2: fondo.</p>';
    html += '<p class="inspector-section">COMPONENTES CLAVE</p>';
    html += selectField('light_key', 'Clave ligero (el más volátil)', options, node.light_key);
    html += selectField('heavy_key', 'Clave pesado (el menos volátil)', options, node.heavy_key);
    html += '<p class="inspector-section">SEPARACIÓN DESEADA</p>';
    html += field('lk_in_bottoms', 'Fracción molar del clave ligero en el fondo', 'mol/mol', node.lk_in_bottoms, {min: 0.000000001});
    html += field('hk_in_distillate', 'Fracción molar del clave pesado en el destilado', 'mol/mol', node.hk_in_distillate, {min: 0.000000001});
    html += '<p class="inspector-section">OPERACIÓN</p>';
    html += field('reflux_ratio', 'Relación de reflujo L/D (debe superar la mínima)', '', node.reflux_ratio, {min: 0.01});
    // Simple: presiones a 1 atm y condensador total, salvo que el proyecto ya fije otra cosa.
    const base = defaults(graph.compounds);
    const custom = ['condenser_pressure_kPa', 'reboiler_pressure_kPa', 'condenser_type'].some(key => (node[key] ?? base[key]) !== base[key]);
    if (simple && !custom) html += '<p class="mini">Condensador total y presión de 1 atm (101,325 kPa) en toda la columna.</p>';
    else {
      html += field('condenser_pressure_kPa', 'Presión del condensador', 'kPa', node.condenser_pressure_kPa, {min: 0.1});
      html += field('reboiler_pressure_kPa', 'Presión del reboiler', 'kPa', node.reboiler_pressure_kPa, {min: 0.1});
      html += selectField('condenser_type', 'Condensador', [['total', 'Total'], ['partial', 'Parcial']], node.condenser_type || 'total');
    }
    html += '<p class="mini">Las cargas térmicas se calculan y se informan en los resultados; no hace falta conectar corrientes de energía.</p>';
    return html;
  }

  // Mismos límites que column.validate_shortcut() en el gateway.
  function rigorousIssues(node) {
    const out = [], valid = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
    if (!Number.isInteger(node.stages) || node.stages < 4 || node.stages > 100) out.push('el número de etapas debe ser un entero entre 4 y 100.');
    else if (!Number.isInteger(node.feed_stage) || node.feed_stage < 2 || node.feed_stage > node.stages - 1) out.push(`la etapa de alimentación debe estar entre 2 y ${node.stages - 1}.`);
    const cond = CONDENSER_SPECS[node.condenser_spec], reb = REBOILER_SPECS[node.reboiler_spec];
    if (!cond) out.push('elegí la especificación del condensador.'); else if (!valid(node.condenser_value, cond[2], cond[3])) out.push(`especificá ${cond[0].toLowerCase()} (entre ${cond[2]} y ${cond[3]}).`);
    if (!reb) out.push('elegí la especificación del reboiler.'); else if (!valid(node.reboiler_value, reb[2], reb[3])) out.push(`especificá ${reb[0].toLowerCase()} (entre ${reb[2]} y ${reb[3]}).`);
    if (node.condenser_spec === 'distillate_mol_s' && node.reboiler_spec === 'bottoms_mol_s') out.push('no se pueden fijar a la vez el caudal de destilado y el de fondo.');
    if (!valid(node.condenser_pressure_kPa, 0.1, 100000)) out.push('especificá la presión del condensador en kPa.');
    if (!valid(node.reboiler_pressure_kPa, 0.1, 100000)) out.push('especificá la presión del reboiler en kPa.');
    else if (node.reboiler_pressure_kPa < node.condenser_pressure_kPa) out.push('la presión del reboiler no puede ser menor que la del condensador.');
    if (!['total', 'partial'].includes(node.condenser_type || 'total')) out.push('el tipo de condensador es inválido.');
    if (!valid(node.efficiency ?? 1, 0.05, 1)) out.push('la eficiencia de etapa debe estar entre 0,05 y 1.');
    if (node.condenser_type === 'partial') { if (!valid(node.vapor_flow_mol_s ?? 0, 0, 1e7)) out.push('especificá el caudal molar de vapor de cabeza (mol/s, 0 o más).'); }
    else if (!valid(node.subcooling_C ?? 0, 0, 100)) out.push('el subenfriamiento debe estar entre 0 y 100 °C.');
    return out;
  }

  function issues(node, compounds) {
    if (isRigorous(node)) return rigorousIssues(node);
    const out = [], valid = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
    if (!compounds.includes(node.light_key)) out.push('elegí el componente clave ligero.');
    if (!compounds.includes(node.heavy_key)) out.push('elegí el componente clave pesado.');
    if (node.light_key && node.light_key === node.heavy_key) out.push('los componentes clave deben ser distintos.');
    if (!valid(node.lk_in_bottoms, 1e-9, 0.5)) out.push('especificá la fracción molar del clave ligero en el fondo (entre 0 y 0,5).');
    if (!valid(node.hk_in_distillate, 1e-9, 0.5)) out.push('especificá la fracción molar del clave pesado en el destilado (entre 0 y 0,5).');
    if (!valid(node.reflux_ratio, 0.01, 1000)) out.push('especificá la relación de reflujo (entre 0,01 y 1000).');
    if (!valid(node.condenser_pressure_kPa, 0.1, 100000)) out.push('especificá la presión del condensador en kPa.');
    if (!valid(node.reboiler_pressure_kPa, 0.1, 100000)) out.push('especificá la presión del reboiler en kPa.');
    if (!['total', 'partial'].includes(node.condenser_type || 'total')) out.push('el tipo de condensador es inválido.');
    return out;
  }

  function rigorousResults(node, result) {
    const r = result?.equipment?.[node.id]?.rigorous;
    if (!r) return '';
    const row = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? ' ' + unit : ''}</dd></div>`;
    const profile = r.stage_temperatures_C.map((t, i) => {
      const label = i === 0 ? 'condensador' : i === r.stages - 1 ? 'reboiler' : i === node.feed_stage - 1 ? 'alimentación' : '';
      return `<tr><th>${i + 1}</th><td>${number(t, 2)}</td><td>${label}</td></tr>`;
    }).join('');
    return `<article class="results-card" data-column-results><h3>${esc(node.name)} · etapa por etapa</h3><dl>` +
      row('Etapas (con condensador y reboiler)', number(r.stages, 0)) + row('Etapa de alimentación', number(node.feed_stage, 0)) +
      row('Carga del condensador', number(r.condenser_duty_kW, 2), 'kW') + row('Carga del reboiler', number(r.reboiler_duty_kW, 2), 'kW') +
      row('Temperatura de cabeza', number(r.stage_temperatures_C[0], 2), '°C') + row('Temperatura de fondo', number(r.stage_temperatures_C[r.stages - 1], 2), '°C') + '</dl>' +
      `<details class="component-balances"><summary>Perfil de temperatura</summary><table class="stream-composition"><thead><tr><th>Etapa</th><th>T · °C</th><th></th></tr></thead><tbody>${profile}</tbody></table></details></article>`;
  }

  function resultsHtml(graph, result) {
    return graph.nodes.filter(isColumn).map(node => {
      if (isRigorous(node)) return rigorousResults(node, result);
      const s = result?.equipment?.[node.id]?.shortcut;
      if (!s) return '';
      const row = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? ' ' + unit : ''}</dd></div>`;
      return `<article class="results-card" data-column-results><h3>${esc(node.name)} · método corto</h3><dl>` +
        row('Reflujo mínimo Rmín (Underwood)', number(s.min_reflux)) + row('Reflujo de operación L/D', number(node.reflux_ratio), `· ${number(node.reflux_ratio / s.min_reflux, 3)} × Rmín`) +
        row('Etapas mínimas Nmín (Fenske)', number(s.min_stages, 2)) + row('Etapas teóricas N (Gilliland)', number(s.stages, 2)) +
        row('Etapa óptima de alimentación', number(s.feed_stage, 2)) + row('Carga del condensador', number(s.condenser_duty_kW, 2), 'kW') +
        row('Carga del reboiler', number(s.reboiler_duty_kW, 2), 'kW') + '</dl></article>';
    }).join('');
  }

  return Object.freeze({isShortcut, isRigorous, isColumn, STRING_FIELDS, defaults, clean, inspector, issues, resultsHtml});
})();
