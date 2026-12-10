/* Advertencias de resultado para bombas y máquinas: caudal nulo y alimentación con la fase equivocada.
   Se leen solo de los resultados reales de DWSIM (caudal y fracción molar de vapor de la corriente de entrada).
   Valen para cualquier proceso y para los modos Simple y Avanzado: no cambian el cálculo, solo lo explican. */
'use strict';
globalThis.SimMachineWarnings=(()=>{
  const MACHINES={Pump:'la bomba',Compressor:'el compresor',Expander:'el expansor'};
  const ACTION={Pump:'un bombeo',Compressor:'una compresión',Expander:'una expansión'};
  const NO_FLOW_KG_S=1e-9,VAPOR_TOLERANCE=1e-6;
  const number=(v,d=4)=>Number(v).toLocaleString('es-AR',{maximumFractionDigits:d});
  function vaporFraction(stream){
    const vapor=(stream?.phases||[]).find(p=>p.name==='Vapor');
    if(!vapor)return Array.isArray(stream?.phases)&&stream.phases.length?0:null;
    return Number.isFinite(vapor.fraction)?vapor.fraction:null;
  }
  function inletOf(graph,node){
    const edge=(graph?.edges||[]).find(e=>e.to===node.id&&(e.toPort||'in')==='in'&&(graph.nodes||[]).some(n=>n.id===e.from&&n.type==='MaterialStream'));
    return edge?(graph.nodes||[]).find(n=>n.id===edge.from):null;
  }
  function check(graph,result){
    if(!result?.streams)return [];
    const warnings=[];
    for(const node of graph?.nodes||[]){
      if(!MACHINES[node.type])continue;
      const inlet=inletOf(graph,node),stream=inlet?result.streams[inlet.id]:null;
      if(!stream)continue;
      const base={id:node.id,name:node.name,type:node.type,inlet:inlet.name};
      const flow=stream.mass_flow_kg_s;
      if(Number.isFinite(flow)&&Math.abs(flow)<NO_FLOW_KG_S){
        warnings.push({...base,kind:'no_flow',title:'Sin caudal de entrada',
          message:`«${node.name}» no recibe caudal: «${inlet.name}» tiene 0 kg/s. La potencia calculada no representa ${ACTION[node.type]} real.`,
          hint:'Revisá de dónde viene esa corriente. Por ejemplo, la salida de líquido de un reactor o de un separador queda vacía cuando todo el producto sale como vapor.'});
        continue;
      }
      const vapor=vaporFraction(stream);
      if(node.type==='Pump'&&Number.isFinite(vapor)&&vapor>VAPOR_TOLERANCE){
        warnings.push({...base,kind:'vapor_feed',vapor,title:'Bomba alimentada con vapor',
          message:`La entrada de «${node.name}» («${inlet.name}») contiene vapor: fracción molar de vapor ${number(vapor)} según DWSIM. Una bomba mueve líquidos; con vapor el resultado puede no tener sentido físico y en un equipo real habría cavitación.`,
          hint:'Enfriá o condensá la corriente antes de bombearla, por ejemplo con un enfriador hasta líquido subenfriado, o tomá la salida de líquido de un separador. Para gases se usa un compresor.'});
      }
    }
    return warnings;
  }
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function html(warnings,{compact=false}={}){
    if(!warnings.length)return '';
    return `<div class="machine-warnings" role="alert">${warnings.map(w=>`<p class="machine-warning"><strong>⚠ ${esc(w.title)}${compact?'':' · '+esc(w.name)}</strong><span>${esc(w.message)}</span><span class="machine-warning-hint">${esc(w.hint)}</span></p>`).join('')}</div>`;
  }
  return {check,html,vaporFraction,MACHINES};
})();
