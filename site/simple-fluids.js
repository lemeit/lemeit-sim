/* Fluidos tipo del modo Simple (0.73.0): cada uno trae sus compuestos y el modelo termodinámico
   que ya usan los ejemplos validados (las soluciones acuosas, desde 0.75.0, se comprobaron con el motor real). «Otro…» abre el catálogo completo del motor.
   Solo cambia cómo se eligen compuestos y modelo; el proyecto guardado es el mismo que en Avanzado. */
'use strict';
globalThis.SimFluids=(()=>{
  const FLUIDS=Object.freeze([
    {id:'agua',label:'Agua',detail:'Agua sola · tablas de vapor',compounds:['Water'],model:'Steam Tables (IAPWS-IF97)'},
    {id:'agua-etanol',label:'Agua y etanol',detail:'Mezcla líquida · NRTL',compounds:['Water','Ethanol'],model:'NRTL'},
    {id:'aire',label:'Aire',detail:'Nitrógeno y oxígeno · Peng-Robinson',compounds:['Nitrogen','Oxygen'],model:'Peng-Robinson (PR)'},
    {id:'benceno-tolueno',label:'Benceno y tolueno',detail:'Hidrocarburos aromáticos · Peng-Robinson',compounds:['Benzene','Toluene'],model:'Peng-Robinson (PR)'},
    {id:'gas-natural',label:'Gas natural liviano',detail:'Metano, etano y propano · Peng-Robinson',compounds:['Methane','Ethane','Propane'],model:'Peng-Robinson (PR)'},
    // Soluciones acuosas (0.75.0), comprobadas con el motor real: ver docs/soluciones-salinas.md.
    {id:'agua-de-mar',label:'Agua de mar',detail:'Agua y sal marina · IAPWS-08, hasta 12 % de sal',compounds:['Water','Salt'],model:'Seawater IAPWS-08'},
    {id:'agua-azucar',label:'Agua y azúcar',detail:'Solución de sacarosa · NRTL',compounds:['Water','Sucrose'],model:'NRTL'},
    {id:'salmuera-nacl',label:'Salmuera de NaCl',detail:'Agua y cloruro de sodio · NRTL, sin disociación',compounds:['Water','Sodium Chloride'],model:'NRTL'}
  ].map(f=>Object.freeze({...f,compounds:Object.freeze([...f.compounds])})));
  const OTHER='otro';
  // Solo se ofrecen los fluidos que el motor conectado puede resolver.
  const available=catalog=>FLUIDS.filter(f=>(catalog?.models||[]).includes(f.model)&&f.compounds.every(c=>(catalog?.compounds||[]).includes(c)));
  const match=(compounds=[],model='')=>FLUIDS.find(f=>f.model===model&&f.compounds.length===compounds.length&&f.compounds.every(c=>compounds.includes(c)))||null;
  const byId=id=>FLUIDS.find(f=>f.id===id)||null;
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function choices(catalog,selected){
    const button=(id,label,detail,extra='')=>`<button type="button" class="fluid-option${extra}" data-fluid-choice="${esc(id)}" aria-pressed="${String(selected===id)}"><strong>${esc(label)}</strong><span>${esc(detail)}</span></button>`;
    return available(catalog).map(f=>button(f.id,f.label,f.detail)).join('')+button(OTHER,'Otro…','Elegir compuestos y modelo del catálogo',' fluid-other');
  }
  return Object.freeze({FLUIDS,OTHER,available,match,byId,choices});
})();
