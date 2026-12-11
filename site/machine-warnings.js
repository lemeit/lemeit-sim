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
    // Evaporador sin evaporación (0.77.1): lo arma SimEvaporator, que conoce la temperatura de ebullición.
    if(typeof SimEvaporator!=='undefined')warnings.push(...SimEvaporator.warnings(graph,result));
    return warnings;
  }
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function html(warnings,{compact=false}={}){
    if(!warnings.length)return '';
    return `<div class="machine-warnings" role="alert">${warnings.map(w=>`<p class="machine-warning"><strong>⚠ ${esc(w.title)}${compact?'':' · '+esc(w.name)}</strong><span>${esc(w.message)}</span><span class="machine-warning-hint">${esc(w.hint)}</span></p>`).join('')}</div>`;
  }
  // Mensajes en inglés del motor DWSIM sobre bombas y compresores: se traducen y se asocian al equipo nombrado.
  const ENGINE_MESSAGES=[
    {pattern:/The inlet stream carries no liquid, so there is nothing for a pump to move\.?(?:\s*Cool or pressuri[sz]e the feed until it condenses, or use a compressor if it is a gas\.?)?/i,types:['Pump'],kind:'vapor_feed',
      text:'La entrada no tiene líquido: no hay nada que la bomba pueda mover. Enfriá o presurizá la alimentación hasta que condense, o usá un compresor si es un gas.',
      title:'Bomba alimentada solo con vapor',
      message:name=>`DWSIM no pudo calcular «${name}»: su entrada es todo vapor y una bomba solo mueve líquidos. En un equipo real la bomba cavitaría o quedaría bloqueada por vapor.`,
      hint:'Enfriá o presurizá la alimentación hasta que sea líquida, o tomá la salida de líquido de un separador. Si la corriente es un gas, usá un compresor.'},
    {pattern:/There is a vapou?r phase in the suction of the pump\.?/i,types:['Pump'],kind:'vapor_feed',
      text:'Hay vapor en la succión de la bomba.',
      title:'Bomba alimentada con vapor',
      message:name=>`DWSIM detectó vapor en la succión de «${name}». Una bomba mueve líquidos; con vapor cavitaría.`,
      hint:'Enfriá o condensá la corriente antes de bombearla, o tomá la salida de líquido de un separador.'},
    {pattern:/Liquid phase detected in compressor inlet\.?/i,types:['Compressor'],kind:'liquid_feed',
      text:'Se detectó líquido en la entrada del compresor.',
      title:'Compresor alimentado con líquido',
      message:name=>`DWSIM detectó líquido en la entrada de «${name}». Un compresor mueve gases; el líquido lo dañaría.`,
      hint:'Calentá la corriente hasta que sea todo vapor o separá el líquido antes de comprimir. Para líquidos se usa una bomba.'}
  ];
  // La traducción general vive en el catálogo central (engine-messages.js); esta tabla queda como respaldo si no está cargado.
  function translate(message){if(globalThis.SimMessages)return SimMessages.translate(message).text;let text=String(message??'');for(const m of ENGINE_MESSAGES)text=text.replace(m.pattern,m.text);return text;}
  function fromError(graph,message){
    const text=String(message??''),warnings=[];
    for(const m of ENGINE_MESSAGES){
      if(!m.pattern.test(text))continue;
      for(const node of graph?.nodes||[]){
        if(!m.types.includes(node.type)||!text.includes(node.name+':'))continue;
        const inlet=inletOf(graph,node);
        warnings.push({id:node.id,name:node.name,type:node.type,inlet:inlet?.name,kind:m.kind,failed:true,title:m.title,message:m.message(node.name),hint:m.hint});
      }
    }
    return warnings;
  }
  return {check,html,vaporFraction,translate,fromError,MACHINES};
})();
