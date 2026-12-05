/* Historia de versiones: línea de tiempo con bifurcaciones (Online → Desktop → Debian / Windows).
   Lee versiones.json (generado desde los historiales) y dibuja un SVG; no depende del motor ni del proyecto. */
(()=>{
'use strict';
const NS='http://www.w3.org/2000/svg';
const LANES={online:0,desktop:1,debian:2,windows:3};
const seriesOf=id=>id.split('-')[0].split('.').slice(0,2).join('.');
const byNumber=(a,b)=>a.split('.').map(Number).reduce((r,n,i)=>r||n-Number(b.split('.')[i]),0);

// Agrupa las versiones de cada rama por serie (0.57.x) y las ordena en el tiempo.
function groups(doc,mode){
  const map=new Map();
  doc.versiones.forEach((v,index)=>{
    const serie=['debian','windows'].includes(v.rama)?v.id:seriesOf(v.id),key=v.rama+':'+serie;
    if(!map.has(key))map.set(key,{rama:v.rama,serie,versiones:[],hitos:[],fecha:v.fecha,orden:index});
    const group=map.get(key);group.versiones.push(v);if(v.hito)group.hitos.push(v.hito);
    if(v.fecha<group.fecha)group.fecha=v.fecha;
  });
  let list=[...map.values()];
  if(mode==='resumen')list=list.filter(g=>g.hitos.length||g.versiones.some(v=>!v.padre)||isLatest(doc,g));
  const laneOrder=rama=>LANES[rama]??9;
  return list.sort((a,b)=>a.fecha.localeCompare(b.fecha)||laneOrder(a.rama)-laneOrder(b.rama)||a.orden-b.orden);
}
function isLatest(doc,group){
  const same=doc.versiones.filter(v=>v.rama===group.rama);
  return same.length>0&&group.versiones.includes(same.at(-1));
}

// Calcula posiciones: x por orden cronológico, y por carril de rama.
function layout(doc,mode='completo'){
  const step=mode==='resumen'?92:20,left=76,laneGap=64,top=150;
  // Los hitos ocupan más espacio; las series intermedias se dibujan como puntos juntos.
  let cursor=left;
  const list=groups(doc,mode),nodes=list.map(g=>{const gap=mode==='resumen'?step:(g.hitos.length?64:12);cursor+=gap;return {...g,x:cursor,y:top+(LANES[g.rama]??0)*laneGap};});
  const lastOf=rama=>[...nodes].filter(n=>n.rama===rama);
  const links=[];
  for(const rama of Object.keys(LANES)){
    const own=lastOf(rama);
    for(let i=1;i<own.length;i++)links.push({rama,from:own[i-1],to:own[i],fork:false});
    const info=doc.ramas.find(r=>r.id===rama);
    if(info?.padre&&own.length){
      const candidates=lastOf(info.padre).filter(n=>n.fecha<=own[0].fecha||n.x<own[0].x);
      const parent=candidates.at(-1)||lastOf(info.padre)[0];
      if(parent)links.push({rama,from:parent,to:own[0],fork:true,label:info.etiqueta});
    }
  }
  const lanesUsed=Math.max(...nodes.map(n=>LANES[n.rama]??0)),width=Math.max(...nodes.map(n=>n.x))+left+150,height=top+laneGap*lanesUsed+150;
  return {nodes,links,width,height,top,laneGap};
}

const el=(name,attrs={},text)=>{const node=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);if(text!==undefined)node.textContent=text;return node;};
function describe(group){
  const first=group.versiones[0],last=group.versiones.at(-1);
  const range=first.id===last.id?first.id:`${first.id} → ${last.id}`;
  return {title:group.hitos[0]||`Serie ${group.serie}`,range,date:first.fecha===last.fecha?first.fecha:`${first.fecha} → ${last.fecha}`,summary:last.resumen,count:group.versiones.length};
}
function render(container,doc,mode='completo'){
  const plan=layout(doc,mode),svg=el('svg',{viewBox:`0 0 ${plan.width} ${plan.height}`,role:'group','aria-label':'Línea de tiempo de versiones de SimProX Online y Desktop',class:'history-svg'});
  const laneNames=new Map(doc.ramas.map(r=>[r.id,r.nombre]));
  for(const rama of Object.keys(LANES)){
    if(!plan.nodes.some(n=>n.rama===rama))continue;
    const y=plan.top+LANES[rama]*plan.laneGap;
    svg.append(el('text',{x:8,y:y+4,class:`history-lane hv-${rama}`},laneNames.get(rama)||rama));
  }
  for(const link of plan.links){
    const {from,to}=link,mid=(from.x+to.x)/2;
    const d=link.fork?`M${from.x} ${from.y} C${from.x+30} ${from.y} ${to.x-40} ${to.y} ${to.x} ${to.y}`:`M${from.x} ${from.y} L${to.x} ${to.y}`;
    svg.append(el('path',{d,class:`history-link hv-${link.rama}${link.fork?' is-fork':''}`}));
    if(link.fork&&link.label)svg.append(el('text',{x:mid-10,y:Math.max(from.y,to.y)-6,class:`history-fork hv-${link.rama}`},link.label));
  }
  const detail=container.querySelector('.history-detail');
  const show=group=>{if(!detail)return;const d=describe(group);detail.replaceChildren();
    const h=document.createElement('strong');h.textContent=`${d.title} · ${laneNames.get(group.rama)||group.rama}`;
    const p=document.createElement('p');p.textContent=`${d.range} · ${d.date}${d.count>1?` · ${d.count} versiones`:''}`;
    const s=document.createElement('p');s.textContent=d.summary;detail.append(h,p,s);};
  plan.nodes.forEach(group=>{
    const d=describe(group),node=el('g',{class:`history-node hv-${group.rama}${group.hitos.length?' is-milestone':''}`,tabindex:'0',role:'button','aria-label':`${d.title}, ${d.range}, ${d.date}`,transform:`translate(${group.x} ${group.y})`});
    node.append(el('title',{},`${d.title} · ${d.range} · ${d.date}`));
    node.append(el('circle',{r:group.hitos.length?7:4}));
    if(group.hitos.length){
      const label=group.hitos[0];
      node.append(el('text',{class:'history-label',transform:group.rama==='online'?'translate(5 -12) rotate(-32)':'translate(5 16) rotate(32)'},label));
    }
    node.addEventListener('click',()=>show(group));
    node.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();show(group);}});
    svg.append(node);
  });
  const scroll=container.querySelector('.history-scroll')||container;scroll.replaceChildren(svg);
  const latest=plan.nodes.filter(n=>n.rama==='online').at(-1);if(latest)show(latest);
  return plan;
}
async function init(){
  for(const container of document.querySelectorAll('[data-version-history]')){
    const mode=container.dataset.versionHistory||'completo';
    container.innerHTML='<div class="history-scroll" tabindex="0" role="region" aria-label="Línea de tiempo de versiones"></div><div class="history-detail" aria-live="polite"></div>';
    try{
      const response=await fetch(container.dataset.source||'versiones.json',{cache:'no-cache'});
      if(!response.ok)throw new Error('HTTP '+response.status);
      render(container,await response.json(),mode);
    }catch{container.querySelector('.history-scroll').textContent='No se pudo cargar la historia de versiones.';}
  }
}
globalThis.SimHistory={layout,groups,describe,render};
if(typeof document!=='undefined'&&document.querySelector('[data-version-history]'))init();
})();
