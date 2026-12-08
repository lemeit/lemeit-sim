/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Columna de destilación shortcut (0.63): ficha, revisión previa y tarjeta de resultados.
 * El gateway (column.py) arma el XML de DWSIM con los componentes clave; el editor solo pide los datos.
 */
'use strict';

const SimColumn = (() => {
  const isShortcut = node => node?.type === 'ShortcutColumn';
  const number = (value, digits = 4) => Number.isFinite(value) ? value.toLocaleString('es-AR', {maximumFractionDigits: digits}) : '—';

  function defaults(compounds) {
    return {light_key: compounds[0] || '', heavy_key: compounds[1] || '', lk_in_bottoms: 0.01, hk_in_distillate: 0.01, reflux_ratio: 2,
      condenser_pressure_kPa: 101.325, reboiler_pressure_kPa: 101.325, condenser_type: 'total'};
  }

  function clean(node, compounds) {
    if (!compounds.includes(node.light_key)) node.light_key = '';
    if (!compounds.includes(node.heavy_key)) node.heavy_key = '';
  }

  function inspector(node, graph) {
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
    html += field('condenser_pressure_kPa', 'Presión del condensador', 'kPa', node.condenser_pressure_kPa, {min: 0.1});
    html += field('reboiler_pressure_kPa', 'Presión del reboiler', 'kPa', node.reboiler_pressure_kPa, {min: 0.1});
    html += selectField('condenser_type', 'Condensador', [['total', 'Total'], ['partial', 'Parcial']], node.condenser_type || 'total');
    html += '<p class="mini">Las cargas térmicas se calculan y se informan en los resultados; no hace falta conectar corrientes de energía.</p>';
    return html;
  }

  // Mismos límites que column.validate_shortcut() en el gateway.
  function issues(node, compounds) {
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

  function resultsHtml(graph, result) {
    return graph.nodes.filter(isShortcut).map(node => {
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

  return Object.freeze({isShortcut, defaults, clean, inspector, issues, resultsHtml});
})();
