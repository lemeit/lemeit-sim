/* Explorador de casos: filtrar nunca carga ni modifica una simulación. */
'use strict';
globalThis.SimExamplesBrowser=(()=>{
 const clean=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function matches({number,category,text},query,filter='all'){
  const term=clean(query.trim());
  return (filter==='all'||category===filter)&&(!term||(/^\d{1,2}$/.test(term)?number===term.padStart(2,'0'):clean(text).includes(term)));
 }
 function mount({openGuide}){
  const dialog=document.getElementById('examples-dialog'),search=document.getElementById('examples-search'),bookKey=row=>row.dataset.book.split(/[.-]/).map(Number),
   byBook=(a,b)=>{const x=bookKey(a),y=bookKey(b);for(let i=0;i<Math.max(x.length,y.length);i++)if((x[i]||0)!==(y[i]||0))return(x[i]||0)-(y[i]||0);return 0;},
   all=[...dialog.querySelectorAll('.example-entry')],
   general=all.filter(row=>!row.dataset.book).sort((a,b)=>Number(a.dataset.number)-Number(b.dataset.number)),
   felder=all.filter(row=>row.dataset.book).sort(byBook),rows=[...general,...felder];let filter='all';
  // Los problemas de Felder y Rousseau van aparte, con la numeración del libro y sin número correlativo.
  const felderTitle=document.createElement('h3');felderTitle.className='examples-group-title';felderTitle.textContent='Problemas de Felder';
  rows[0]?.parentElement.append(...general,...(felder.length?[felderTitle]:[]),...felder);
  const quick=document.getElementById('examples-quick-menu');
  if(quick){
   const numbered=document.createElement('details');
   numbered.className='examples-category';
   const numberedTitle=document.createElement('summary');
   numberedTitle.textContent='Por número';
   numbered.append(numberedTitle);
   function addExample(parent,row){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=(row.dataset.book?'':row.dataset.number+' · ')+row.querySelector('[data-example-title]').textContent;
    if(row.dataset.mode)button.dataset.mode=row.dataset.mode;
    button.addEventListener('click',()=>row.querySelector('[data-example]').click());
    parent.append(button);
   }
   general.forEach(row=>addExample(numbered,row));
   quick.append(numbered);
   const names={balances:'Balances de materia',energia:'Energía',mezclas:'Mezcla y separación',reacciones:'Reactores',recirculacion:'Recirculación',dinamica:'Dinámica',equipos:'Equipos',felder:'Problemas de Felder'};
   const groups=new Map();
   for(const row of [...general,...felder]){const category=row.dataset.category;if(!groups.has(category))groups.set(category,[]);groups.get(category).push(row);}
   for(const [category,items] of groups){const section=document.createElement('details');section.className='examples-category';const title=document.createElement('summary');title.textContent=names[category]||category.charAt(0).toUpperCase()+category.slice(1);section.append(title);
    items.forEach(row=>addExample(section,row));if(items.every(row=>row.dataset.mode==='avanzado'))section.dataset.mode='avanzado';quick.append(section);}
   for(const section of quick.querySelectorAll('details')){
    section.addEventListener('toggle',()=>{if(section.open)for(const other of quick.querySelectorAll('details'))if(other!==section)other.open=false;});
   }
  }
  // En Simple (0.78.0) solo se listan los ejemplos que se calculan en Simple.
  const simpleView=()=>document.body?.dataset?.workspaceView==='simple';
  function refresh(){let count=0;const visible=rows.filter(row=>!(simpleView()&&row.dataset.mode==='avanzado'));for(const row of rows){row.hidden=!visible.includes(row)||!matches({number:row.dataset.number,category:row.dataset.category,text:row.textContent},search.value,filter);if(!row.hidden)count++;}felderTitle.hidden=felder.every(row=>row.hidden);document.getElementById('examples-count').textContent=count+' de '+visible.length+' ejemplos'+(simpleView()&&visible.length<rows.length?' · los demás, en Avanzado':'');document.getElementById('examples-empty').hidden=count!==0;}
  // Los filtros de categoría sin ejemplos visibles (p. ej. Reactores en Simple) se ocultan.
  const syncFilters=()=>{const simple=simpleView();dialog.querySelectorAll('[data-example-filter]').forEach(button=>{const category=button.dataset.exampleFilter;button.hidden=simple&&category!=='all'&&rows.every(row=>row.dataset.category!==category||row.dataset.mode==='avanzado');if(button.hidden&&filter===category){filter='all';dialog.querySelector('[data-example-filter="all"]')?.click();}});};
  syncFilters();document.addEventListener('simprox-view',syncFilters);
  dialog.querySelectorAll('[data-example-title]').forEach(button=>button.onclick=()=>{const row=button.closest('.example-entry');row.querySelector('[data-example]').click();});
  search.addEventListener('input',refresh);search.addEventListener('keydown',event=>{if(event.key==='Enter')event.preventDefault();});
  dialog.querySelectorAll('[data-example-filter]').forEach(button=>button.onclick=()=>{filter=button.dataset.exampleFilter;dialog.querySelectorAll('[data-example-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));refresh();});
  dialog.querySelectorAll('[data-example-guide]').forEach(button=>button.onclick=()=>{dialog.close();openGuide(button.dataset.exampleGuide);});refresh();document.addEventListener('simprox-view',refresh);
 }
 return {matches,mount};
})();
