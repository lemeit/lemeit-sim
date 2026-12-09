/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Bloques lógicos «Ajuste» (0.62) y «Especificación» (0.62.1): ficha, validación previa y tabla de iteraciones.
 * Replica en el editor las variables que el gateway (adjust.py) acepta y que el motor lee.
 */
'use strict';

const SimAdjust = (() => {
  const LABELS = {
    temperature_C: ['Temperatura', '°C'], pressure_kPa: ['Presión', 'kPa'], mass_flow: ['Caudal másico', 'kg/s'],
    molar_flow: ['Caudal molar', 'mol/s'], outlet_C: ['Temperatura de salida', '°C'], duty_kW: ['Calor', 'kW'],
    delta_t_K: ['Variación de temperatura', 'K'], split: ['Fracción a la salida 1', ''],
    outlet1_mass_kg_s: ['Caudal másico de la salida 1', 'kg/s'], outlet1_mol_s: ['Caudal molar de la salida 1', 'mol/s'],
    outlet_pressure_kPa: ['Presión de salida', 'kPa'], delta_p_kPa: ['Caída o aumento de presión', 'kPa'],
    kv: ['Coeficiente Kv', ''], opening_pct: ['Apertura', '%'], pressure_ratio: ['Relación de presiones', ''],
    power_kW: ['Potencia', 'kW'], efficiency_pct: ['Eficiencia', '%'], heat_duty_kW: ['Calor intercambiado', 'kW'],
    hot_out_C: ['Salida caliente', '°C'], cold_out_C: ['Salida fría', '°C'], area_m2: ['Área', 'm²'],
    u_W_m2K: ['Coeficiente global U', 'W/m²K'], conversion: ['Conversión', '%']
  };
  const STREAM_QUANTITIES = {
    temperature_C: ['Temperatura', '°C'], pressure_kPa: ['Presión', 'kPa'], mass_flow_kg_s: ['Caudal másico', 'kg/s'],
    molar_flow_mol_s: ['Caudal molar', 'mol/s'], vapor_fraction: ['Fracción de vapor', '']
  };
  const MACHINE_FIELDS = {outlet_pressure: ['outlet_pressure_kPa'], delta_p: ['delta_p_kPa'], pressure_ratio: ['pressure_ratio'], power: ['power_kW']};

  const isBlock = node => node?.type === 'Adjust' || node?.type === 'Spec';
  const isFeedNode = (node, graph) => node.type === 'MaterialStream' && !graph.edges.some(edge => edge.to === node.id);

  function manipulable(node, graph) {
    switch (node.type) {
      case 'MaterialStream': {
        if (!isFeedNode(node, graph)) return [];
        const spec = node.flash_spec || 'TP', fields = [];
        if (spec === 'TP' || spec === 'TV') fields.push('temperature_C');
        if (spec !== 'TV') fields.push('pressure_kPa');
        fields.push((node.flow_basis || 'mass') === 'mass' ? 'mass_flow' : 'molar_flow');
        return fields;
      }
      case 'Heater': case 'Cooler':
        return {temperature: ['outlet_C'], duty: ['duty_kW'], delta_t: ['delta_t_K']}[node.calc_mode || 'temperature'] || [];
      case 'Splitter':
        return {ratio: ['split'], mass_flow: ['outlet1_mass_kg_s'], molar_flow: ['outlet1_mol_s']}[node.split_mode || 'ratio'] || [];
      case 'Valve':
        return {outlet_pressure: ['outlet_pressure_kPa'], delta_p: ['delta_p_kPa'], kv: ['kv', 'opening_pct']}[node.calc_mode || 'outlet_pressure'] || [];
      case 'Pump': case 'Compressor': case 'Expander':
        return [...(MACHINE_FIELDS[node.calc_mode || 'outlet_pressure'] || []), 'efficiency_pct'];
      case 'HeatExchanger':
        return {duty: ['heat_duty_kW'], hot_out: ['hot_out_C'], cold_out: ['cold_out_C'], ua: ['area_m2', 'u_W_m2K']}[node.calc_mode || 'duty'] || [];
      case 'ConversionReactor': case 'EquilibriumReactor':
        return [...(node.type === 'ConversionReactor' ? ['conversion'] : []), ...((node.thermal_mode || 'temperature') === 'temperature' ? ['outlet_C'] : [])];
      default: return [];
    }
  }

  function quantities(node, graph) {
    if (!node) return [];
    if (node.type === 'MaterialStream') {
      return [...Object.entries(STREAM_QUANTITIES).map(([key, [label, unit]]) => [key, label, unit]),
        ...graph.compounds.map(compound => ['mass_fraction:' + compound, 'Fracción másica de ' + compound, 'kg/kg'])];
    }
    if (node.type === 'EnergyStream' || isBlock(node)) return [];
    return [['energy_to_fluid_kW', 'Energía neta al fluido', 'kW']];
  }

  const physical = graph => graph.nodes.filter(node => !isBlock(node));

  function defaults(type = 'Adjust') {
    if (type === 'Spec') return {manipulated_node: '', manipulated_field: '', controlled_node: '', controlled_quantity: '', slope: 1, intercept: 0, min: 0, max: 100, tolerance: 0.001, max_iterations: 20};
    return {manipulated_node: '', manipulated_field: '', controlled_node: '', controlled_quantity: '', target: null, min: 0, max: 100, tolerance: 0.001, max_iterations: 20};
  }

  function clean(node, graph) {
    // Si cambió la especificación del objeto, la variable elegida puede dejar de existir.
    const target = graph.nodes.find(other => other.id === node.manipulated_node);
    if (!target) {node.manipulated_node = ''; node.manipulated_field = '';}
    else if (!manipulable(target, graph).includes(node.manipulated_field)) node.manipulated_field = '';
    const controlled = graph.nodes.find(other => other.id === node.controlled_node);
    if (!controlled) {node.controlled_node = ''; node.controlled_quantity = '';}
    else if (!quantities(controlled, graph).some(([key]) => key === node.controlled_quantity)) node.controlled_quantity = '';
  }

  function inspector(node, graph) {
    clean(node, graph);
    const options = list => [['', 'Elegí…'], ...list];
    const manipulatedNodes = physical(graph).filter(other => manipulable(other, graph).length);
    const controlledNodes = physical(graph).filter(other => quantities(other, graph).length);
    const manipulated = graph.nodes.find(other => other.id === node.manipulated_node);
    const controlled = graph.nodes.find(other => other.id === node.controlled_node);
    const unit = controlled ? (quantities(controlled, graph).find(([key]) => key === node.controlled_quantity)?.[2] || '') : '';
    const spec = node.type === 'Spec';
    let html = spec
      ? '<p class="inspector-description">Obliga a una variable de entrada (y) a cumplir y = a·x + b, donde x se lee de otra variable del proceso, recalculando con DWSIM hasta que ambas sean consistentes. Es un bloque lógico: no se conecta con corrientes.</p>'
      : '<p class="inspector-description">Varía una variable de entrada, recalculando el proceso con DWSIM, hasta que otra variable alcance el valor objetivo. Es un bloque lógico: no se conecta con corrientes.</p>';
    html += `<p class="inspector-section">${spec ? 'VARIABLE DEPENDIENTE (y)' : 'VARIABLE QUE SE AJUSTA'}</p>`;
    html += selectField('manipulated_node', 'Objeto', options(manipulatedNodes.map(other => [other.id, other.name])), node.manipulated_node);
    if (manipulated) html += selectField('manipulated_field', 'Variable', options(manipulable(manipulated, graph).map(key => [key, LABELS[key][0] + (LABELS[key][1] ? ' · ' + LABELS[key][1] : '')])), node.manipulated_field);
    html += `<p class="inspector-section">${spec ? 'VARIABLE FUENTE (x)' : 'VARIABLE CONTROLADA'}</p>`;
    html += selectField('controlled_node', 'Objeto', options(controlledNodes.map(other => [other.id, other.name])), node.controlled_node);
    if (controlled) html += selectField('controlled_quantity', 'Variable', options(quantities(controlled, graph).map(([key, label, u]) => [key, label + (u ? ' · ' + u : '')])), node.controlled_quantity);
    const fieldUnit = manipulated && node.manipulated_field ? LABELS[node.manipulated_field][1] : '';
    if (spec) html += '<p class="inspector-section">RELACIÓN  y = a·x + b</p>' + field('slope', 'Pendiente a', fieldUnit && unit ? fieldUnit + '/' + unit : '', node.slope) + field('intercept', 'Ordenada b', fieldUnit, node.intercept);
    else html += field('target', 'Valor objetivo', unit, node.target);
    html += '<p class="inspector-section">LÍMITES Y CONVERGENCIA</p>';
    html += field('min', spec ? 'Mínimo de la variable dependiente' : 'Mínimo de la variable ajustada', fieldUnit, node.min) + field('max', spec ? 'Máximo de la variable dependiente' : 'Máximo de la variable ajustada', fieldUnit, node.max);
    html += field('tolerance', 'Tolerancia', unit, node.tolerance, {min: 0.000000001}) + field('max_iterations', 'Iteraciones máximas', '', node.max_iterations, {min: 3});
    html += '<p class="mini">' + (spec ? 'La relación se resuelve con el método de la secante.' : 'El ajuste usa el método de la secante.') + ' Si no se alcanza dentro de los límites, el cálculo lo informa.</p>';
    return html;
  }

  // Devuelve el mensaje del primer bloque incompleto o inválido; cadena vacía si todo está en orden.
  function missing(graph) {
    const blocks = graph.nodes.filter(isBlock);
    if (blocks.length > 4) return 'Usá como máximo 4 bloques lógicos (ajustes y especificaciones).';
    for (const block of blocks) {
      clean(block, graph);
      if (!block.manipulated_node || !block.manipulated_field) return `«${block.name}»: elegí qué variable se ajusta.`;
      if (!block.controlled_node || !block.controlled_quantity) return `«${block.name}»: elegí qué variable se controla.`;
      if (block.type === 'Spec') {
        if (!Number.isFinite(block.slope)) return `«${block.name}»: falta la pendiente a.`;
        if (!Number.isFinite(block.intercept)) return `«${block.name}»: falta la ordenada b.`;
      } else if (!Number.isFinite(block.target)) return `«${block.name}»: falta el valor objetivo.`;
      if (!Number.isFinite(block.min) || !Number.isFinite(block.max) || !(block.min < block.max)) return `«${block.name}»: el mínimo debe ser menor que el máximo.`;
      if (!(block.tolerance > 0)) return `«${block.name}»: la tolerancia debe ser positiva.`;
      if (!Number.isInteger(block.max_iterations) || block.max_iterations < 3 || block.max_iterations > 30) return `«${block.name}»: las iteraciones deben estar entre 3 y 30.`;
    }
    return '';
  }

  function resultsHtml(result) {
    if (!Array.isArray(result?.adjusts) || !result.adjusts.length) return '';
    const number = value => Number.isFinite(value) ? value.toLocaleString('es-AR', {maximumFractionDigits: 6}) : '—';
    return '<section class="results-section" id="adjust-results"><h3>Bloques lógicos</h3>' + result.adjusts.map(report => {
      const m = report.manipulated, c = report.controlled;
      const quantity = c.quantity.startsWith('mass_fraction:') ? 'Fracción másica de ' + c.quantity.split(':')[1] : (STREAM_QUANTITIES[c.quantity]?.[0] || 'Energía neta al fluido');
      const relation = report.kind === 'spec' && report.relation
        ? `y = ${number(report.relation.slope)}·x + ${number(report.relation.intercept)}, con x = ${esc(c.name)} · ${esc(quantity)} = ${number(c.value)} ⇒ y = ${number(c.target)}.`
        : `${esc(c.name)} · ${esc(quantity)}: objetivo ${number(c.target)}, resultado ${number(c.value)}.`;
      return `<details class="adjust-report" open><summary><b>${esc(report.name)}</b> · ${esc(m.name)}: ${esc(m.label)} = <b>${number(m.value)}</b> ${esc(m.unit)} · ${report.iterations} iteraciones</summary>` +
        `<p class="mini">Valor inicial ${number(m.start)} ${esc(m.unit)}. ${relation}</p>` +
        '<table class="stream-composition"><thead><tr><th>Iteración</th><th>' + esc(m.label) + '</th><th>' + esc(quantity) + '</th><th>Error</th></tr></thead><tbody>' +
        report.history.map(row => `<tr><th>${row.iteration}</th><td>${number(row.value)}</td><td>${number(row.controlled)}</td><td>${number(row.error)}</td></tr>`).join('') + '</tbody></table></details>';
    }).join('') + '</section>';
  }

  return Object.freeze({isBlock, manipulable, quantities, defaults, clean, inspector, missing, resultsHtml, LABELS});
})();
