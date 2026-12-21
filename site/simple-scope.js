/* Alcance del modo Simple (0.78.0): qué equipos y opciones se calculan en Simple.
   Un proyecto que usa algo de afuera se abre y se ve igual, pero para calcularlo hay que pasar a Avanzado.
   Los ejemplos que lo requieren solo aparecen en Avanzado. */
'use strict';
globalThis.SimSimpleScope=(()=>{
  const TYPES=Object.freeze(['MaterialStream','EnergyStream','Mixer','Splitter','Separator','ComponentSeparator','Evaporator','Crystallizer','Tank','Heater','Cooler','Pump','Valve','Compressor','ShortcutColumn']);
  const allowed=new Set(TYPES);
  // usesAdvanced y label vienen del editor; sin ellos se evalúan solo los tipos y el régimen.
  function requirements(graph,{usesAdvanced=()=>false,label=type=>type}={}){
    const nodes=graph?.nodes||[],reasons=[];
    const outside=[...new Set(nodes.filter(n=>!allowed.has(n.type)).map(n=>label(n.type)))];
    if(outside.length)reasons.push(outside.join(', '));
    if(graph?.simulation?.regime==='dynamic')reasons.push('régimen dinámico');
    const advanced=nodes.filter(n=>allowed.has(n.type)&&usesAdvanced(n)).map(n=>n.name);
    if(advanced.length)reasons.push(`opciones avanzadas en ${advanced.join(', ')}`);
    return Object.freeze({simple:!reasons.length,reasons:Object.freeze(reasons)});
  }
  const message=reasons=>`Este proyecto usa funciones del modo Avanzado (${reasons.join('; ')}). En Simple se puede ver y editar, pero para calcularlo pasá a Avanzado.`;
  return Object.freeze({TYPES,requirements,message});
})();
