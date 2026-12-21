/* Enlaces didácticos fijos a la wiki propia. No accede a proyectos ni envía datos. */
'use strict';
globalThis.SimContextHelp = (() => {
  const root = 'https://wiki.lemeit.ar/sim/';
  const docs = Object.freeze({
    MaterialStream: ['fundamentos-corrientes-balances/', 'Corrientes, estado y balances'],
    EnergyStream: ['energia-operaciones-termicas/', 'Energía y operaciones térmicas'],
    Mixer: ['fundamentos-corrientes-balances/', 'Mezclas y balances'],
    Splitter: ['grados-libertad-especificaciones/', 'Grados de libertad y reparto'],
    Adjust: ['grados-libertad-especificaciones/', 'Ajuste: despejar una variable de diseño'],
    Spec: ['grados-libertad-especificaciones/', 'Especificación: variable dependiente y = a·x + b'],
    ComponentSeparator: ['fundamentos-corrientes-balances/', 'Balances de materia con recuperaciones dadas'],
    Crystallizer: ['equilibrio-fases-flash/', 'Solubilidad y cristalización'],
    Separator: ['equilibrio-fases-flash/', 'Equilibrio de fases y flash'],
    Evaporator: ['equilibrio-fases-flash/', 'Evaporación y elevación del punto de ebullición'],
    Heater: ['energia-operaciones-termicas/', 'Calentamiento y balance energético'],
    Cooler: ['energia-operaciones-termicas/', 'Enfriamiento y balance energético'],
    HeatExchanger: ['energia-operaciones-termicas/', 'Intercambiadores de calor'],
    Tank: ['corrientes-propiedades/', 'Tanque y tiempo de residencia'],
    Expander: ['bombas-valvulas-presion/', 'Expansión de gases y trabajo de eje'],
    Compressor: ['bombas-valvulas-presion/', 'Compresión de gases y potencia de eje'],
    Pump: ['bombas-valvulas-presion/', 'Bombas y cambios de presión'],
    Valve: ['bombas-valvulas-presion/', 'Válvulas y estrangulamiento'],
    ConversionReactor: ['reactores-estequiometria/', 'Reacciones y conversión'],
    CSTR: ['reactores-estequiometria/', 'Reactores y cinética química'],
    Polymerization: ['reactores-estequiometria/', 'Reacciones y estequiometría'],
    PFR: ['reactores-estequiometria/', 'Reactores y cinética química'],
    ShortcutColumn: ['destilacion-etapas-equilibrio/', 'Columna shortcut: Fenske, Underwood y Gilliland'],
    RigorousColumn: ['destilacion-etapas-equilibrio/', 'Columna rigurosa etapa por etapa'],
    AbsorptionColumn: ['equilibrio-fases-flash/', 'Equilibrio de fases'],
    ReliefValve: ['diagramas-conexiones/', 'Diagramas y conexiones'],

    EquilibriumReactor: ['reactores-estequiometria/', 'Reacciones y equilibrio']
  });
  const chapters = Object.freeze({
    specifications: ['grados-libertad-especificaciones/', 'Grados de libertad y especificaciones'],
    properties: ['modelos-termodinamicos/', 'Selección de modelos termodinámicos'],
    connections: ['diagramas-conexiones/', 'Diagramas y conexiones'],
    validation: ['diagnostico-validacion/', 'Diagnóstico y validación']
  });
  function get(type) {
    const entry = docs[type];
    return entry ? { url: root + entry[0], title: entry[1] } : null;
  }
  function chapter(key) {
    const entry = chapters[key];
    return entry ? { url: root + entry[0], title: entry[1] } : null;
  }
  function link(type) {
    const guide = get(type);
    if (!guide) return '';
    return '<p class="inspector-wiki-help"><a href="' + guide.url +
      '" target="_blank" rel="noopener noreferrer" aria-label="Abrir capítulo de la wiki: ' +
      guide.title + '">' + guide.title + ' ↗</a></p>';
  }
  return Object.freeze({ get, chapter, link });
})();
