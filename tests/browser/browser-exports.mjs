import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {inflateSync} from 'node:zlib';
import {chromium} from 'playwright';

const load=(path)=>readFile(new URL(path,import.meta.url));
const onlineVersion=JSON.parse(await load('../../package.json')).version;
const example=await load('../../site/examples/MulticomponentBalance.json');
const result=await load('../fixtures/example6-results.json');
const catalog=await load('../../site/catalog-cache.json');
const csp="default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; script-src 'self'; connect-src 'self'; base-uri 'none'";
const types={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',json:'application/json',ttf:'font/ttf',png:'image/png'};

async function browserPage(t, simulationResult=result,setup,view='complete'){
  const server=createServer(async (request,response)=>{
    const path=new URL(request.url,'http://localhost').pathname;
    response.setHeader('Content-Security-Policy',csp);
    try{
      if(path==='/api/catalog'||path==='/api/simulate'||path==='/api/status'){
        response.setHeader('Content-Type','application/json');
        response.end(path.endsWith('/catalog')?catalog:path.endsWith('/simulate')?simulationResult:JSON.stringify({gateway_version:'0.35.0',state:'ready',supported_equipment:['MaterialStream','EnergyStream','Mixer','Splitter','Heater','Cooler','Separator','Pump','Compressor','Expander','Tank','Valve','HeatExchanger','ConversionReactor','EquilibriumReactor'],supported_features:['simple_material_recycle'],started_at:'2026-11-18T16:00:00Z',uptime_s:100}));
      }else if(/^\/[a-zA-Z0-9_./-]+$/.test(path)){
        response.setHeader('Content-Type',types[path.split('.').at(-1)]??'application/octet-stream');
        response.end(await load('../../site'+path));
      }else response.writeHead(404).end();
    }catch{response.writeHead(404).end();}
  });
  server.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{executablePath:'/opt/pw-browsers/chromium'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await setup?.(page);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`,{waitUntil:'networkidle'});
  if(view==='complete')await page.locator('#workspace-view').click();
  return page;
}

// Gráficas vive en Herramientas (0.71.0); en Avanzado también queda el ícono de la barra.
async function openChartsFromTools(page){await page.locator('#tools-menu > summary').click();await page.locator('#charts-menu-open').click();}

test('Guía: índice completo y navegación fija en pantallas anchas y angostas',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.setViewportSize({width:1280,height:800});
  await page.locator('#examples-menu > summary').click();
  await page.locator('#examples-browser-button').click();
  await page.locator('#examples-guide-link').click();
  const guide=page.locator('#guide-dialog');
  const index=guide.locator('.exercise-index');
  const reader=guide.locator('.guide-reader');
  const pager=guide.locator('.guide-pager');
  const search=guide.getByRole('searchbox',{name:'Buscar ejercicio'});
  await index.getByRole("link").first().waitFor();
  assert.equal(await index.getByRole('link').count(),35);
  assert.equal(await guide.getByRole('button',{name:'Redimensionar ventana'}).count(),0);
  for(const size of [{width:1280,height:800},{width:390,height:680}]){
    await page.setViewportSize(size);
    const before=await pager.boundingBox();
    await index.getByRole('link',{name:/28 · Desalación por evaporación/}).click();
    assert.match(await guide.locator('#guide-current').textContent(),/^28 ·/);
    await guide.locator('#guide-next').click();
    assert.match(await guide.locator('#guide-current').textContent(),/^29 ·/);
    await guide.locator('#guide-next').click();
    assert.match(await guide.locator('#guide-current').textContent(),/^Felder 4.4-1 ·/);
    await guide.locator('#guide-next').click();
    assert.match(await guide.locator('#guide-current').textContent(),/^Felder 4.4-2 ·/);
    await guide.locator('#guide-next').click();
    assert.match(await guide.locator('#guide-current').textContent(),/^Felder 4.5-1 ·/);
    await guide.locator('#guide-next').click();
    assert.match(await guide.locator('#guide-current').textContent(),/^Felder 4.5-2 ·/);
    await guide.locator('#guide-next').click();
    assert.match(await guide.locator('#guide-current').textContent(),/^Felder 4.7 ·/);
    await guide.locator('#guide-next').click();
    assert.match(await guide.locator('#guide-current').textContent(),/^Felder 6.5-2 ·/);
    assert.equal(await guide.locator('#guide-next').getAttribute('aria-disabled'),'true');
    assert.ok(await reader.evaluate(node=>node.scrollTop>0));
    assert.deepEqual(await pager.boundingBox(),before);
    const searchBox=await search.boundingBox();
    assert.ok(searchBox && searchBox.y>=0 && searchBox.y+searchBox.height<=size.height);
  }
  await search.fill('21');
  assert.equal(await index.getByRole('link').count(),1);
  assert.match(await guide.locator('#guide-current').textContent(),/^21 ·/);
  await guide.getByRole('button',{name:'Cerrar guía',exact:true}).click();
  assert.equal(await guide.isVisible(),false);
  await page.setViewportSize({width:1280,height:800});
  await page.reload({waitUntil:'networkidle'});
  await page.locator('#help-menu > summary').click();
  assert.equal(await page.locator('#help-menu').getByRole('link',{name:'Historia de versiones'}).count(),0);
  await page.locator('#about-button').click();
  assert.equal(await page.locator('#about-dialog [data-online-version]').textContent(),'SimProX Online · '+onlineVersion);
});

test('Portada: se pueden copiar ambos bloques de instalación',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  const url=new URL('/portada.html',page.url());
  await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:url.origin});
  await page.goto(url.href);
  await page.getByText('Instalación y requisitos de Debian',{exact:true}).click();
  for(const id of ['install-deb','install-offline']){
    const button=page.locator(`[data-copy-command="${id}"]`);
    await button.click();
    await button.locator('..').getByRole('status').getByText('Copiado',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),await page.locator('#'+id).textContent());
  }
});

test('Portada: el contenido y la navegación aprovechan el ancho disponible',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.setViewportSize({width:1600,height:900});
  await page.goto(new URL('/portada.html',page.url()).href);
  const main=await page.locator('main').boundingBox();
  const nav=await page.getByRole('navigation',{name:'Navegación principal'}).boundingBox();
  const lastLink=await page.getByRole('navigation').getByRole('link',{name:'Contacto'}).boundingBox();
  const description=await page.locator('section[aria-labelledby="motor-title"] > p').filter({hasText:'Los cálculos los realiza'}).boundingBox();
  assert.ok(main.width>1500);
  assert.equal(description.width,main.width);
  assert.ok(Math.abs(nav.x+nav.width-lastLink.x-lastLink.width)<1);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await page.getByRole('navigation').getByRole('link').count(),6);
});

test('Portada: Proyectos Lemeit y Contacto están en la misma fila en escritorio',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.goto(new URL('/portada.html',page.url()).href);
  const signature=await page.locator('footer .project-signature').boundingBox();
  const contact=await page.locator('footer .contact').boundingBox();
  assert.ok(signature && contact);
  assert.ok(signature.x + signature.width < contact.x);
  assert.ok(Math.abs(signature.y-contact.y)<5);
});

async function reloadCompleteEditor(page){
  await page.reload({waitUntil:'networkidle'});
  await page.locator('#workspace-view').click();
}

test('El editor vuelve a Vista Simple al recargar, incluso con una preferencia antigua',async t=>{
  const page=await browserPage(t,result,async page=>{
    await page.addInitScript(()=>localStorage.setItem('simprox-workspace-view','complete'));
  },'simple');
  assert.equal(await page.locator('body').getAttribute('data-workspace-view'),'simple');
  await page.locator('#workspace-view').click();
  assert.equal(await page.locator('body').getAttribute('data-workspace-view'),'complete');
  await page.reload({waitUntil:'networkidle'});
  assert.equal(await page.locator('body').getAttribute('data-workspace-view'),'simple');
});

async function download(page,click){
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:8000}),click()]);
  return {name:file.suggestedFilename(),bytes:await readFile(await file.path())};
}

async function openProject(page,bytes){
  await page.locator('#file-input').setInputFiles({name:'proceso.json',mimeType:'application/json',buffer:bytes});
  await page.locator('#diagram .node').first().waitFor({timeout:5000});
}

async function exportDiagram(page,format,configure=async()=>{}){
  await page.locator('.diagram-export-tool').click();
  const dialog=page.locator('#diagram-export-dialog');
  await dialog.locator('[name=format]').selectOption(format);
  await configure(dialog);
  try{return await download(page,()=>dialog.getByRole('button',{name:'Descargar'}).click());}
  catch(error){throw new Error('Descarga '+format+': '+await dialog.getByRole('status').textContent(),{cause:error});}
}

function pdfStreams(bytes){
  const source=bytes.toString('latin1');
  const streams=[];
  for(const match of source.matchAll(/\/Filter \/FlateDecode[^>]*>>\s*stream\r?\n/g)){
    const start=match.index+match[0].length;
    const end=source.indexOf('\nendstream',start);
    streams.push(inflateSync(bytes.subarray(start,end)).toString('latin1'));
  }
  return streams;
}

test('Editor: Ejemplo 6 calculado, archivos de resultados y Acerca de tras recargar',async t=>{
  const page=await browserPage(t);
  await reloadCompleteEditor(page);
  assert.equal(await page.locator('.sim-brand sup:visible').innerText(),'Online');
  await page.getByText('Ayuda',{exact:true}).click();
  await page.locator('#about-button').click();
  assert.equal(await page.locator('#about-dialog [data-online-version]').innerText(),'SimProX Online · '+onlineVersion);
  await page.keyboard.press('Escape');

  await openProject(page,example);
  await page.locator('#calculate-button').click();
  await page.waitForFunction(()=>document.querySelector('#calculation-state').textContent==='Resultados vigentes');
  for(const [kind,decimal,suffix,expected] of [
    ['csv','comma','corrientes-coma.csv','941,2494715054087;44,919060011504634'],
    ['csv','point','corrientes-punto.csv','941.2494715054087,44.919060011504634'],
    ['xlsx','point','.xlsx','<c t="n" s="1"><v>941.2494715054087</v></c>'],
  ]){
    await page.getByText('Archivo',{exact:true}).click();
    await page.getByRole('button',{name:'Exportar tablas · Excel / CSV…',exact:true}).click();
    const dialog=page.locator('#data-export-dialog');
    await dialog.locator('[name=format]').selectOption(kind);
    if(kind==='csv'){await dialog.locator('[name=scope]').selectOption('streams');await dialog.locator('[name=decimal]').selectOption(decimal);}
    const file=await download(page,()=>dialog.getByRole('button',{name:'Descargar',exact:true}).click());
    assert.ok(file.name.endsWith(suffix),file.name);assert.ok(file.bytes.includes(expected),kind);
  }
  await page.getByText('Archivo',{exact:true}).click();await page.getByRole('button',{name:'Exportar tablas · Excel / CSV…',exact:true}).click();
  const allDialog=page.locator('#data-export-dialog');await allDialog.locator('[name=format]').selectOption('csv');
  assert.equal(await allDialog.locator('[name=scope]').inputValue(),'all');
  const allCsv=await download(page,()=>allDialog.getByRole('button',{name:'Descargar',exact:true}).click());
  for(const section of ['Corrientes','Balances','Componentes','Datos'])assert.ok(allCsv.bytes.toString().includes(section));
  const svg=await exportDiagram(page,'svg');
  assert.match(svg.bytes.toString(),/F1 · Base acuosa.*25.*°C/s);
});

test('Editor: SVG completo fuera del viewport, selección, PNG transparente y PDF vectorial',async t=>{
  const page=await browserPage(t);
  const wide=JSON.parse(example);
  // Separar un grupo del viewport con coordenadas de ambos signos.
  wide.nodes.push({id:'far',type:'Mixer',name:'Equipo lejano Ω',x:-2100,y:1850});
  const extra=30-wide.nodes.length;
  for(let i=0;i<extra;i++){
    wide.nodes.push({id:'valve-'+i,type:'Valve',name:'Válvula '+(i+1),
      x:1200+(i%8)*190,y:800+Math.floor(i/8)*180});
  }
  await openProject(page,Buffer.from(JSON.stringify(wide)));
  const first=await exportDiagram(page,'svg');
  const svg=first.bytes.toString();
  assert.match(svg,/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg,/Equipo lejano Ω/);
  assert.match(svg,/Válvula 18/);
  assert.match(svg,/viewBox="-\d+ -?\d+ \d{4,} \d{4,}"/);
  assert.doesNotMatch(svg,/<(?:image|script|foreignObject)\b|stream-hit|resize-handle|data-node/);
  const editorRoute=await page.locator('#diagram [data-node="s1"] .stream-line').getAttribute('d');
  assert.ok(svg.includes(`d="${editorRoute}"`));
  await page.evaluate(()=>{zoom=3;viewX=500;viewY=500;renderDiagram();});
  const zoomed=await exportDiagram(page,'svg');
  assert.equal(zoomed.bytes.toString(),svg);

  await page.evaluate(()=>{selection={nodes:['m1','s1']};renderDiagram();});
  const selected=await exportDiagram(page,'svg',dialog=>dialog.locator('[name=scope]').selectOption('selection'));
  assert.match(selected.name,/-seleccion\.svg$/);
  assert.match(selected.bytes.toString(),/M1 · Mezcla ternaria/);
  assert.match(selected.bytes.toString(),/S1 · Mezcla inicial/);
  assert.doesNotMatch(selected.bytes.toString(),/Equipo lejano|Producto B|selection/);
  const [width,height]=selected.bytes.toString().match(/\bwidth="(\d+)" height="(\d+)"/).slice(1).map(Number);

  const png=await exportDiagram(page,'png',async dialog=>{
    await dialog.locator('[name=background]').selectOption('transparent');
    await dialog.locator('[name=scale]').selectOption('3');
  });
  assert.equal(png.bytes.subarray(1,4).toString(),'PNG');
  assert.equal(png.bytes.readUInt32BE(16),width*3);
  assert.equal(png.bytes.readUInt32BE(20),height*3);
  const pixels=await page.evaluate(async base64=>{
    const image=new Image();
    image.src='data:image/png;base64,'+base64;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    const drawing=canvas.getContext('2d');
    drawing.drawImage(image,0,0);
    const data=drawing.getImageData(0,0,image.width,image.height).data;
    return {corner:data[3],ink:data.some((value,index)=>index%4===3&&value>0)};
  },png.bytes.toString('base64'));
  assert.deepEqual(pixels,{corner:0,ink:true});

  const pdf=await exportDiagram(page,'pdf',async dialog=>{
    await dialog.locator('[name=scope]').selectOption('all');
    await dialog.locator('[name=paper]').selectOption('a3');
    await dialog.locator('[name=orientation]').selectOption('portrait');
    await dialog.locator('[name=margin]').selectOption('20');
    await dialog.locator('[name=fit]').selectOption('reduce');
  });
  const source=pdf.bytes.toString('latin1');
  assert.match(source,/^%PDF-/);
  assert.match(source,/\/MediaBox \[0 0 841\.8\d* 1190\.5\d*\]/);
  assert.doesNotMatch(source,/\/Subtype \/Image/);
  const content=pdfStreams(pdf.bytes).find(stream=>stream.includes(' Tf'));
  assert.ok(content,'El contenido contiene texto vectorial');
  assert.match(content,/-?\d+(?:\.\d*)? -?\d+(?:\.\d*)? l\n/);
  assert.ok(source.includes('/ToUnicode'),'El PDF incluye una tabla Unicode para las etiquetas');

  const pdfSelection=await exportDiagram(page,'pdf',async dialog=>{
    await dialog.locator('[name=scope]').selectOption('selection');
    await dialog.locator('[name=paper]').selectOption('a4');
    await dialog.locator('[name=orientation]').selectOption('landscape');
    await dialog.locator('[name=fit]').selectOption('fill');
  });
  assert.match(pdfSelection.name,/-seleccion\.pdf$/);
  assert.match(pdfSelection.bytes.toString('latin1'),/\/MediaBox \[0 0 841\.8\d* 595\.2\d*\]/);

  const limits=await page.evaluate(()=>{
    try{SimDiagramFiles.pngSize(8000,8000,4);}catch(error){return error.message;}
  });
  assert.match(limits,/Reducí la escala/);
});


test('Rótulo editable en SVG y balances incorporados al PDF',async t=>{
  const page=await browserPage(t);
  await openProject(page,example);
  await page.locator('#exercise-open').click();
  await page.locator('#project-tab-report').click();
  await page.locator('#report-student').fill('Alumno Ejemplo');
  await page.locator('#report-studentId').fill('EST-007');
  await page.locator('#report-subject').fill('Fisica 5');
  await page.locator('#report-institution').fill('Escuela de prueba');
  await page.locator('#exercise-form button[type=submit]').click();
  assert.equal(await page.locator('#exercise-dialog').evaluate(el=>el.open),false);
  const drawing=await exportDiagram(page,'svg');
  const source=drawing.bytes.toString();
  for(const value of ['Alumno Ejemplo','EST-007','Fisica 5','Escuela de prueba','ENUNCIADO'])assert.ok(source.includes(value),value);
  await page.locator('#calculate-button').click();
  await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
  const withBalances=await exportDiagram(page,'pdf',async dialog=>{
    await dialog.locator('[name=balances]').check();
  });
  const pdfSource=withBalances.bytes.toString('latin1');
  assert.match(pdfSource,/^%PDF-/);
  const pageObjects=[...pdfSource.matchAll(/\/Type \/Page\b/g)];
  assert.equal(pageObjects.length,1,'El PDF reúne diagrama y balances en una única lámina');
  const withoutBalances=await exportDiagram(page,'pdf',async dialog=>{
    await dialog.locator('[name=balances]').uncheck();
  });
  const regularPages=[...withoutBalances.bytes.toString('latin1').matchAll(/\/Type \/Page\b/g)];
  assert.equal(regularPages.length,1,'El rótulo no agrega páginas extra por sí solo');
});


test('Archivo ordenado y vista previa de reporte Oficio con rótulo y tablas',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 await page.getByText('Archivo',{exact:true}).click();
 const fileMenu=page.locator('#file-menu .menu-panel');
 // Las tres formas de almacenamiento llevan nombres explícitos.
 await page.getByRole('button',{name:'Reporte PDF · diagrama y balances…'}).click();
 const dlg=page.locator('#diagram-export-dialog');
 assert.equal(await dlg.locator('[name=format]').inputValue(),'pdf');
 await dlg.locator('[name=paper]').selectOption('oficio');
 await dlg.locator('[name=orientation]').selectOption('landscape');
 await dlg.locator('[name=balances]').uncheck(); // sin cálculo previo
 await dlg.locator('[name=streams]').uncheck();
 await dlg.locator('[name=equipment]').check();
 await dlg.locator('#diagram-export-preview').click();
 await dlg.locator('#diagram-print-preview:not([hidden]) img').waitFor();
 const img=await dlg.locator('#diagram-preview-image').getAttribute('src');
 assert.ok(img.includes('data:image/svg+xml'));
 assert.ok(decodeURIComponent(img).includes('SimProx'));
 assert.ok((await dlg.locator('#diagram-preview-caption').textContent()).includes('OFICIO'));
 const pdf=await download(page,()=>dlg.getByRole('button',{name:'Descargar',exact:true}).click());
 assert.match(pdf.bytes.toString('latin1'),/^%PDF-/);
 assert.equal([...pdf.bytes.toString('latin1').matchAll(/\/Type \/Page\b/g)].length,1,'Oficio debe reunir diagrama y tablas en una lámina');
 await page.getByText('Archivo',{exact:true}).click();
 await page.getByRole('button',{name:'Exportar imagen · SVG / PNG…'}).click();
 assert.equal(await dlg.locator('[name=format]').inputValue(),'svg');
});


test('Lámina A4: tablas compactas sin texto fuera de márgenes y diagrama con prioridad visual',async t=>{
  const page=await browserPage(t);
  const measured=await page.evaluate(()=>{
    const ns='http://www.w3.org/2000/svg',shape=document.createElementNS(ns,'svg');
    shape.setAttribute('viewBox','0 0 540 190');
    shape.setAttribute('width','540');shape.setAttribute('height','190');
    const line=document.createElementNS(ns,'path');
    line.setAttribute('d','M20 65 H520');line.setAttribute('stroke','#345');line.setAttribute('fill','none');shape.append(line);
    const tables=[
      {name:'Equipos',rows:[['Equipo','Tipo','Entradas','Salidas'],['Reactor','ConversionReactor',1,2]]},
      {name:'Corrientes',rows:[['Corriente','Caudal (kg/s)','Temp. (°C)','Presión (kPa)','H (kJ/kg)','S (kJ/(kg K))','Dens. (kg/m³)','Caudal molar (mol/s)'],['Alimentación',1,500,101.33,1189,3.583,.1893,83.26],['Producto vapor',1,500,101.33,1064,3.883,.2272,69.39],['Producto líquido',-2e-16,500,101.33,1064,3.883,.2272,-1.54e-14]]},
      {name:'Balances',rows:[['Equipo','Entrada (kg/s)','Salida (kg/s)','Residuo masa (kg/s)','Energía hacia fluido (kW)','Reactivo','Transferencia'],['Reactor',1,1,0,-6837,'Sí','Calor']]},
      {name:'Componentes',rows:[['Equipo','Componente','Entrada (kg/s)','Salida (kg/s)','Residuo o consumo neto (kg/s)','Interpretación'],['Reactor','Hydrogen',.1119,.05595,.05595,'Consumo (+), generación (-)'],['Reactor','Oxygen',.8881,.444,.4441,'Consumo (+), generación (-)'],['Reactor','Water',0,.5,-.5,'Consumo (+), generación (-)']]}
    ];
    const options={paper:'a4',orientation:'landscape',margin:15,titleBlock:true,tables,report:{student:'Alumno de prueba',subject:'Física'}};
    const sheet=SimSheetLayout.sheet(shape,'Formación de agua',options);
    sheet.style.position='absolute';sheet.style.left='-10000px';document.body.append(sheet);
    const box=sheet.viewBox.baseVal;
    const texts=[...sheet.querySelectorAll('text')];
    const errors=texts.filter(node=>{
      if(!node.textContent.trim())return false;
      const r=node.getBBox();
      return r.x<38||r.x+r.width>box.width-36||r.y+r.height>box.height-35;
    }).map(node=>node.textContent);
    const fontSizes=[...sheet.querySelectorAll('text')].map(t=>Number(t.getAttribute('font-size')||0));
    const chart=sheet.querySelector('g[transform]');
    const match=chart.getAttribute('transform').match(/scale\(([\d.]+)\)/);
    const chartScale=Number(match?.[1]||0);
    const tiny=sheet.textContent.includes('≈ 0');
    sheet.remove();
    return {errors,chartScale,tiny,smallFonts:fontSizes.filter(x=>x<=6.1).length,views:[box.width,box.height]};
  });
  assert.deepEqual(measured.errors,[],'Ningún texto puede salir de los márgenes impresos');
  assert.ok(measured.chartScale>.5,'El diagrama no debe quedar reducido a una miniatura');
  assert.ok(measured.tiny,'Residuos numéricos próximos a cero usan formato compacto');
  assert.ok(measured.smallFonts>25,'El reporte aplica tipografía reducida a las tablas');
  assert.ok(measured.views[0]>measured.views[1],'La lámina se conserva horizontal');
});


test('Ficha integrada: actividad, notas y rótulo comparten un guardado; cancelar no modifica el proyecto',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 await page.locator('#exercise-open').click();
 const editor=page.locator('#exercise-dialog');
 const originalStatement=await editor.locator('#exercise-statement').inputValue();
 await editor.locator('#project-tab-notes').click();
 const originalNoteCount=await editor.locator('.exercise-note-row').count();
 await editor.locator('#project-tab-report').click();
 const originalStudent=await editor.locator('#report-student').inputValue();
 await editor.locator('#project-tab-activity').click();
 await editor.locator('#exercise-statement').fill('Enunciado original de prueba');
 await editor.locator('#project-tab-notes').click();
 await editor.locator('#exercise-new-note').click();
 assert.equal(await editor.locator('.exercise-note-row').count(),originalNoteCount+1);
 await editor.locator('#project-tab-report').click();
 await editor.locator('#report-student').fill('Alumno 1');
 await editor.locator('#project-editor-cancel').click();
 await page.locator('#exercise-open').click();
 assert.equal(await editor.locator('#exercise-statement').inputValue(),originalStatement);
 await editor.locator('#project-tab-notes').click();
 assert.equal(await editor.locator('.exercise-note-row').count(),originalNoteCount);
 await editor.locator('#project-tab-report').click();
 assert.equal(await editor.locator('#report-student').inputValue(),originalStudent);
 await editor.locator('#project-tab-activity').click();
 await editor.locator('#exercise-statement').fill('Trabajo integrado');
 await editor.locator('#project-tab-notes').click();
 await editor.locator('#exercise-new-note').click();
 await editor.locator('#project-tab-report').click();
 await editor.locator('#report-student').fill('Alumno 2');
 await editor.getByRole('button',{name:'Guardar cambios'}).click();
 assert.equal(await editor.evaluate(el=>el.open),false);
 await page.locator('#exercise-open').click();
 assert.equal(await editor.locator('#exercise-statement').inputValue(),'Trabajo integrado');
 await editor.locator('#project-tab-notes').click();
 assert.equal(await editor.locator('.exercise-note-row').count(),originalNoteCount+1);
 await editor.locator('#project-tab-report').click();
 assert.equal(await editor.locator('#report-student').inputValue(),'Alumno 2');
 await editor.locator('#project-editor-report').click();
 assert.equal(await page.locator('#diagram-export-dialog').evaluate(el=>el.open),true);
 assert.equal(await page.locator('#diagram-export-form [name=format]').inputValue(),'pdf');
});


test('Reporte PDF incluye enunciado, consignas y observaciones completos sin truncar',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 await page.locator('#exercise-open').click();
 await page.locator('#exercise-statement').fill('Enunciado: calcular un balance de materia de prueba.');
 await page.locator('#exercise-instructions').fill('Consigna 1: identificar las corrientes.\nConsigna 2: analizar el caudal final.');
 await page.locator('#exercise-observations').fill('Observación del estudiante: cierre de masa correcto.');
 await page.locator('#exercise-form').getByRole('button',{name:'Guardar cambios'}).click();
 const layout=await page.evaluate(()=>{
   const shape=document.createElementNS('http://www.w3.org/2000/svg','svg');
   shape.setAttribute('viewBox','0 0 560 180');
   shape.setAttribute('width','560');shape.setAttribute('height','180');
   const options={paper:'a4',orientation:'landscape',margin:15,titleBlock:true,includeActivity:true,tables:[],
     exercise:{statement:'Balance de materia breve',instructions:'Identificar entradas y salidas',observations:'Balance cerrado'}};
   const short=SimSheetLayout.sheet(shape,'Caso didáctico',options);
   const shortText=short.textContent;
   const huge='Párrafo largo de prueba con distintas operaciones de balance. '.repeat(140);
   const longOptions={...options,exercise:{statement:huge,instructions:'Consigna final A',observations:'Observación final B'}};
   const long=SimSheetLayout.sheet(shape,'Caso didáctico',longOptions);
   const annex=SimSheetLayout.activityAnnexes('Caso didáctico',{...longOptions,resolvedOrientation:'landscape'});
   return {shortText,inline:short.dataset.activityAnnex,longAnnex:long.dataset.activityAnnex,
     pages:annex.length,fullText:annex.map(p=>p.textContent).join(' ')};
 });
 assert.match(layout.shortText,/Balance de materia breve/);
 assert.match(layout.shortText,/Identificar entradas y salidas/);
 assert.match(layout.shortText,/Balance cerrado/);
 assert.equal(layout.inline,'false');
 assert.equal(layout.longAnnex,'true');
 assert.ok(layout.pages>=2,'El texto didáctico extenso requiere un anexo paginado');
 assert.match(layout.fullText,/Consigna final A/);
 assert.match(layout.fullText,/Observación final B/);
 assert.ok(layout.fullText.includes('operaciones de balance'),'No pierde el contenido largo');

 await page.getByText('Archivo',{exact:true}).click();
 await page.locator('#report-pdf-menu').click();
 const dialog=page.locator('#diagram-export-dialog');
 await dialog.locator('[name=equipment]').uncheck();
 await dialog.locator('[name=balances]').uncheck();
 await dialog.locator('[name=streams]').uncheck();
 assert.equal(await dialog.locator('[name=activity]').isChecked(),true);
 await dialog.locator('#diagram-export-preview').click();
 await dialog.locator('#diagram-print-preview:not([hidden]) img').waitFor();
 const preview=decodeURIComponent((await dialog.locator('#diagram-preview-image').getAttribute('src')).split(',')[1]);
 assert.ok(preview.includes('Enunciado: calcular un balance de materia de prueba.'));
 assert.ok(preview.includes('Consigna 1: identificar las corrientes.'));
 assert.ok(preview.includes('Observación del estudiante: cierre de masa correcto.'));
 const pdf=await download(page,()=>dialog.getByRole('button',{name:'Descargar',exact:true}).click());
 assert.match(pdf.bytes.toString('latin1'),/^%PDF-/);
 assert.equal([...pdf.bytes.toString('latin1').matchAll(/\/Type \/Page\b/g)].length,1,'Actividad corta en una sola A4');
});


test('Anotaciones: insertar texto en el diagrama, editar con doble clic, arrastrar, cancelar y Supr',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const tool=page.locator('#diagram-note-insert');
 assert.equal(await tool.isDisabled(),false);
 await tool.click();
 assert.equal(await tool.getAttribute('aria-pressed'),'true');
 await page.locator('#diagram').click({position:{x:320,y:300}});
 const editor=page.locator('.diagram-note-editor textarea');
 await editor.waitFor();
 await editor.fill('Anotación escrita sobre el diagrama');
 await editor.press('Control+Enter');
 assert.equal(await editor.count(),0);
 const note=page.locator('#diagram [data-exercise-note]').last();
 assert.equal(await note.count(),1);
 assert.match(await note.textContent(),/Anotación escrita sobre el diagrama/);
 await note.dblclick();
 await editor.waitFor();
 await editor.fill('Versión temporal que se cancela');
 await editor.press('Escape');
 assert.match(await note.textContent(),/Anotación escrita sobre el diagrama/);
 await note.dblclick();
 await editor.fill('Anotación corregida directamente');
 await editor.press('Control+Enter');
 assert.match(await note.textContent(),/Anotación corregida directamente/);
 const oldTransform=await note.getAttribute('transform');
 const box=await note.boundingBox();
 await page.mouse.move(box.x+18,box.y+15);
 await page.mouse.down();
 await page.mouse.move(box.x+85,box.y+45,{steps:5});
 await page.mouse.up();
 assert.notEqual(await note.getAttribute('transform'),oldTransform);
 await page.locator('#exercise-open').click();
 await page.locator('#project-tab-notes').click();
 assert.match(await page.locator('#exercise-note-list').textContent().catch(()=>''),/Anotación|/);
 assert.equal(await page.locator('#exercise-note-list textarea').last().inputValue(),'Anotación corregida directamente');
 await page.locator('#project-editor-cancel').click();
 await note.click();
 await page.keyboard.press('Delete');
 assert.equal(await page.locator('#diagram [data-exercise-note]').count(),0);
});


test('Calcular: sin botón fantasma y con luz de progreso y resultado verde',async t=>{
 const page=await browserPage(t);
 assert.equal(await page.locator('#report-open').count(),0,'No debe existir el antiguo botón vacío');
 assert.equal(await page.locator('#calculate-button .calculation-lamp').count(),1);
 await openProject(page,example);
 const button=page.locator('#calculate-button'),status=page.locator('#result-validity');
 await button.click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid',{timeout:12000});
 assert.equal(await button.getAttribute('data-state'),'valid');
 assert.equal(await status.getAttribute('data-state'),'valid');
 assert.match(await status.textContent(),/Cálculo correcto/);
 assert.equal(await button.locator('.calculation-lamp').count(),1,'La luz permanece tras calcular');
});


test('Play de Calcular y exploración posterior sin nuevos POST: equipos, corrientes y estados',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const calc=page.locator('#calculate-button');
 assert.equal(await calc.locator('.calculate-play').count(),1);
 assert.equal(await calc.locator('.calculation-lamp').count(),1);
 assert.equal(await page.locator('#process-explorer-open').isDisabled(),true);
 let requests=0;
 page.on('request',req=>{if(new URL(req.url()).pathname==='/api/simulate')requests++;});
 await calc.click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
 assert.equal(requests,1);
 const explore=page.locator('#process-explorer-open');
 assert.equal(await explore.isDisabled(),false);
 await explore.click();
 const panel=page.locator('#process-explorer-panel');
 assert.equal(await panel.isVisible(),true);
 assert.match(await panel.locator('#process-explorer-counter').textContent(),/Etapa 1 de/);
 assert.equal(await page.locator('#diagram .explorer-current').count(),1);
 assert.ok((await panel.locator('.explorer-reading').count())>0);
 const first=await panel.locator('#process-explorer-title').textContent();
 await page.locator('#process-explorer-next').click();
 assert.notEqual(await panel.locator('#process-explorer-title').textContent(),first);
 assert.equal(await page.locator('#diagram .explorer-current').count(),1);
 const interpretation=panel.locator('#process-explorer-interpretation');
 while(!await page.locator('#diagram .explorer-current[data-node="m1"]').count()&&await page.locator('#process-explorer-next').isEnabled()){
   await page.locator('#process-explorer-next').click();
 }
 assert.equal(await page.locator('#diagram .explorer-current[data-node="m1"]').count(),1);
 await panel.locator('#process-explorer-expand').click();
 assert.equal(await interpretation.isVisible(),true);
 assert.equal(await interpretation.getAttribute('open'),'');
 assert.match(await interpretation.innerText(),/Mezcla adiabática/);
 assert.match(await interpretation.innerText(),/Water · entrada − salida\s+0,83 kg\/s − 0,83 kg\/s/);
 assert.match(await interpretation.innerText(),/ΔḢ · salida − entrada/);
 assert.match(await interpretation.innerText(),/Dentro de tolerancia/);
 const next=page.locator('#process-explorer-next');
 const analysis=interpretation.locator('#process-explorer-analysis');
 assert.ok(await analysis.evaluate(el=>el.textContent.length>0));
 assert.ok(await next.evaluate(button=>{
   const {x,y,width,height,bottom}=button.getBoundingClientRect();
   return bottom<document.querySelector('#process-explorer-summary').getBoundingClientRect().top
     && document.elementFromPoint(x+width/2,y+height/2)===button;
 }));
 const current=await panel.locator('#process-explorer-title').textContent();
 await next.click();
 assert.notEqual(await panel.locator('#process-explorer-title').textContent(),current);
 assert.equal(requests,1,'Explorar nunca vuelve a enviar la simulación');
 while(await page.locator('#process-explorer-back').isEnabled()){
   await page.locator('#process-explorer-back').click();
 }
 assert.equal(await panel.locator('#process-explorer-title').textContent(),first);
 await panel.locator('#process-explorer-close').click();
 assert.equal(await panel.isVisible(),false);
 assert.equal(await page.locator('#diagram .explorer-muted').count(),0);
 await explore.click();
 await page.getByText('Archivo',{exact:true}).click();
 await page.locator('#close-project-button').click();
 await page.locator('#confirm-close-project').click();
 assert.equal(await panel.isVisible(),false,'El explorador se cierra con el proyecto');
 assert.equal(await explore.isDisabled(),true);
});

test('Explorador: diferencia cero de datos faltantes en los balances',async t=>{
 const partial=JSON.parse(result);
 delete partial.balances.find(b=>b.id==='m1').components.Ethanol;
 partial.streams.f1.phases.find(p=>p.name==='Mixture').enthalpy_kJ_kg=null;
 const page=await browserPage(t,JSON.stringify(partial));
 await openProject(page,example);
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
 await page.locator('#process-explorer-open').click();
 const interpretation=page.locator('#process-explorer-interpretation');
 while(!await page.locator('#diagram .explorer-current[data-node="m1"]').count()&&await page.locator('#process-explorer-next').isEnabled()){
   await page.locator('#process-explorer-next').click();
 }
 assert.equal(await page.locator('#diagram .explorer-current[data-node="m1"]').count(),1);
 await page.locator('#process-explorer-expand').click();
 assert.equal(await interpretation.getAttribute('open'),'');
 const text=await interpretation.innerText();
 assert.match(text,/Residuo global\s+0 kg\/s/);
 assert.match(text,/Ethanol · entrada − salida\s+Sin dato de DWSIM − Sin dato de DWSIM/);
 assert.match(text,/Residuo energético bajo el supuesto adiabático\s+Sin dato de DWSIM/);
});
test('Desplazar el lienzo con la rueda presionada o manteniendo Espacio',async t=>{
 const page=await browserPage(t);
 await reloadCompleteEditor(page);
 await page.getByText('Ayuda',{exact:true}).click();
 await page.locator('#about-button').click();
 assert.equal(await page.locator('#about-dialog [data-online-version]').innerText(),'SimProX Online · '+onlineVersion);
 await page.keyboard.press('Escape');
 await openProject(page,example);
 const diagram=page.locator('#diagram');
 assert.equal(await page.locator('#diagram-pan').count(),0);
 await page.locator('#fit-button').click();
 await diagram.focus();
 await page.keyboard.press('Control+a');
 const snapshot=()=>diagram.evaluate(svg=>[...svg.querySelectorAll('.node')].map(n=>n.outerHTML));
 const original=await snapshot();
 const view=()=>diagram.getAttribute('viewBox');
 const initial=await view();
 const drag=async button=>{
   const box=await diagram.boundingBox();
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   await page.mouse.down({button});
   assert.equal(await diagram.evaluate(svg=>svg.classList.contains('panning')),true);
   await page.mouse.move(box.x+box.width/2+54,box.y+box.height/2+32,{steps:4});
   await page.mouse.up({button});
   assert.equal(await diagram.evaluate(svg=>svg.classList.contains('panning')),false);
 };
 await drag('middle');
 const moved=await view();
 assert.notEqual(moved,initial);
 assert.deepEqual(moved.split(' ').slice(2),initial.split(' ').slice(2));
 assert.deepEqual(await snapshot(),original);
 await page.locator('#zoom-in').focus();
 await page.keyboard.down('Space');
 assert.equal(await diagram.evaluate(svg=>svg.classList.contains('pan-mode')),true);
 await drag('left');
 assert.notEqual(await view(),moved);
 assert.deepEqual(await snapshot(),original);
 await page.keyboard.up('Space');
 assert.equal(await diagram.evaluate(svg=>svg.classList.contains('pan-mode')),false);
 assert.deepEqual((await view()).split(' ').slice(2),initial.split(' ').slice(2));
 assert.deepEqual(await snapshot(),original);
 const panned=await view();
 await page.locator('#fit-button').click();
 assert.notEqual(await view(),panned);
});

test('Puertos visibles sin selección en todos los equipos y rotulados en el flash',async t=>{
 const page=await browserPage(t);
 await reloadCompleteEditor(page);
 await page.getByText('Ayuda',{exact:true}).click();
 await page.locator('#about-button').click();
 assert.equal(await page.locator('#about-dialog [data-online-version]').innerText(),'SimProX Online · '+onlineVersion);
 await page.keyboard.press('Escape');
 const project=JSON.parse(await load('../../site/examples/FlashDrum.json'));
 project.edges=project.edges.filter(e=>e.to!=='vapor');
 const equipmentTypes=await page.locator('#diagram-add option').evaluateAll(options=>
   options.map(option=>option.value).filter(type=>type&&!['MaterialStream','EnergyStream','Adjust','Spec'].includes(type)));
 for(const [i,type] of equipmentTypes.entries()){
   if(project.nodes.some(node=>node.type===type))continue;
   project.nodes.push({id:'unit'+i,type,name:type,x:180+(i%6)*210,y:530+Math.floor(i/6)*155});
 }
 await openProject(page,Buffer.from(JSON.stringify(project)));
 const units=page.locator('#diagram .equipment-node');
 assert.equal(await units.count(),equipmentTypes.length);
 assert.deepEqual(await units.evaluateAll(elements=>elements.filter(unit=>{
   const ports=[...unit.querySelectorAll('.port')];
   return ports.length<2||ports.some(p=>Number(getComputedStyle(p).opacity)<=0);
 }).map(unit=>unit.getAttribute('aria-label'))),[]);
 const flash=page.locator('#diagram [data-node="flash"]');
 assert.deepEqual(await flash.locator('.flash-port-label').allTextContents(),['Alimentación','Vapor','Líquido']);
 assert.match(await flash.locator('[data-port="out"][data-index="0"]').getAttribute('aria-label'),/Vapor, libre/);
 assert.match(await flash.locator('[data-port="out"][data-index="1"]').getAttribute('aria-label'),/Líquido, conectado/);
});

test('Barra por categorías, rótulo desde Proyecto y resultados acoplables a la derecha',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const toolbar=page.getByRole('toolbar',{name:'Herramientas del proyecto y del diagrama'});
 assert.deepEqual(await toolbar.locator('.command-group').evaluateAll(groups=>groups.map(g=>g.getAttribute('aria-label'))),
   ['Archivo','Proyecto','Simulación','Diagrama','Vista','Portal']);
 for(const text of ['Insertar texto en el diagrama','Ficha del proyecto','Encuadrar todo el proceso','Mostrar cuadrícula','Abrir diagrama en otra ventana','Pantalla completa']){
   assert.equal(await toolbar.getByRole('button',{name:text,exact:true}).locator('svg').count(),1);
 }
 await page.locator('#project-edit-menu summary').click();
 await page.getByRole('button',{name:'Ficha del proyecto…',exact:true}).click();
 assert.equal(await page.locator('#project-section-activity').isVisible(),true);
 await page.locator('#project-tab-report').click();
 assert.equal(await page.locator('#project-section-report').isVisible(),true);
 await page.keyboard.press('Escape');
 await page.locator('#diagram-menu summary').click();
 await page.locator('#diagram-menu').getByRole('button',{name:'Insertar texto en el diagrama',exact:true}).click();
 assert.equal(await page.locator('#diagram-note-insert').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Escape');
 const results=page.locator('#results-panel');
 assert.equal(await results.getAttribute('data-sim-cad-mode'),'right');
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
 assert.equal(await page.locator('#canvas-model').isVisible(),true);
 assert.equal(await page.locator('#canvas-run-time').isVisible(),true);
 assert.equal(await results.locator('#results > :first-child').getAttribute('class'),'balance-grid');
 await page.setViewportSize({width:950,height:720});
 const titleBar=results.locator('.results-heading');
 assert.ok(await titleBar.evaluate(header=>{
   const row=header.getBoundingClientRect();
   const controls=[...header.querySelectorAll('select,button,a')];
   return controls.length===4&&controls.every(control=>{
     const rect=control.getBoundingClientRect();
     return rect.top>=row.top&&rect.bottom<=row.bottom&&rect.right<=row.right;
   })&&Math.max(...controls.map(c=>c.getBoundingClientRect().top))
       -Math.min(...controls.map(c=>c.getBoundingClientRect().top))<4;
 }));
 assert.equal(await results.getByText('Residuo másico').first().isVisible(),true);
 const streams=results.getByRole('button',{name:'Corrientes',exact:true});
 await streams.click();
 assert.equal(await results.locator('[data-results-content="balances"]').isVisible(),false);
 const stream=results.locator('.stream-result').first();
 await stream.locator('summary').click();
 assert.equal(await stream.getByText('Entalpía',{exact:true}).isVisible(),true);
 assert.ok(await results.locator('#results').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await results.getByRole('button',{name:'Balances',exact:true}).click();
 assert.equal(await results.locator('[data-results-content="balances"]').isVisible(),true);
 await page.setViewportSize({width:1280,height:720});
 const position=results.locator('.sim-cad-position');
 await position.selectOption('bottom');
 assert.equal(await results.getAttribute('data-sim-cad-mode'),'bottom');
 await position.selectOption('float');
 assert.equal(await results.getAttribute('data-sim-cad-mode'),'float');
 const heading=results.locator('.results-heading');
 await heading.focus();
 const left=await results.evaluate(el=>el.getBoundingClientRect().left);
 await page.keyboard.press('ArrowRight');
 assert.ok(await results.evaluate(el=>el.getBoundingClientRect().left)>left);
 await page.locator('#view-menu summary').click();
 await page.locator('#view-reset-layout').click();
 assert.equal(await results.getAttribute('data-sim-cad-mode'),'right');
});

test('La barra abre los menús completos y permite insertar equipos y corrientes',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const toolbar=page.getByRole('toolbar',{name:'Herramientas del proyecto y del diagrama'});
 for(const width of [1280,950,420]){
   await page.setViewportSize({width,height:720});
   for(const trigger of await toolbar.locator('.toolbar-object-picker summary').all()){
     assert.ok(await trigger.evaluate(summary=>{
       const box=summary.getBoundingClientRect(), icon=summary.querySelector('svg').getBoundingClientRect();
       return icon.width>=20&&icon.height>=20&&icon.top>=box.top+3&&icon.bottom<=box.bottom-3
         &&icon.left>=box.left+3&&icon.right<=box.right-3;
     }));
   }
 }
 await page.setViewportSize({width:1280,height:720});
 for(const width of [420,1280]){
   await page.setViewportSize({width,height:720});
   for(const picker of await toolbar.locator('.toolbar-object-picker').all()){
     await picker.locator('summary').click();
     assert.ok(await picker.evaluate(element=>{
       const button=element.querySelector('summary').getBoundingClientRect();
       const menu=element.querySelector('.menu-panel').getBoundingClientRect();
       const anchor=button.left+menu.width<=innerWidth-6?button.left:button.right-menu.width;
       const left=Math.max(6,Math.min(anchor,innerWidth-menu.width-6));
       return Math.abs(menu.left-left)<1&&Math.abs(menu.top-button.bottom-3)<1;
     }));
     await page.keyboard.press('Escape');
   }
 }
 const triggers=toolbar.locator('[data-toolbar-menu]');
 assert.equal(await triggers.count(),7);
 for(const trigger of await triggers.all()){
   const menu=page.locator('#'+await trigger.getAttribute('aria-controls'));
   await trigger.click();
   assert.equal(await trigger.getAttribute('aria-expanded'),'true');
   assert.equal(await menu.locator('.menu-panel').isVisible(),true);
   await page.keyboard.press('Escape');
   assert.equal(await trigger.getAttribute('aria-expanded'),'false');
 }
 const nodes=page.locator('#diagram .node');
 const count=await nodes.count();
 await toolbar.locator('#toolbar-equipment summary').click();
 const equipment=toolbar.locator('#toolbar-equipment .menu-panel');
 assert.ok(await equipment.locator('[data-insert-type]').first().evaluate(row=>{
   const icon=row.querySelector('svg').getBoundingClientRect();
   const label=row.querySelector('span').getBoundingClientRect();
   return icon.right<label.left&&label.top>=icon.top&&label.bottom<=icon.bottom;
 }));
 assert.deepEqual(await equipment.locator('.menu-section-label').allTextContents(),
   ['Mezcla y división','Separación y almacenamiento','Presión y transporte','Intercambio térmico','Reacción','Bloques lógicos']);
 assert.deepEqual(await equipment.locator('[data-insert-type]').evaluateAll(items=>items.map(item=>item.dataset.insertType)),
   await page.locator('#palette [data-type]:not([data-type$="Stream"])').evaluateAll(items=>items.map(item=>item.dataset.type)));
 await equipment.getByRole('button',{name:'Separador flash',exact:true}).click();
 assert.equal(await nodes.count(),count+1);
 await toolbar.locator('#toolbar-streams summary').click();
 const streams=toolbar.locator('#toolbar-streams .menu-panel');
 assert.equal(await streams.getByRole('button').count(),2);
 for(const type of ['MaterialStream','EnergyStream']){
   const palette=page.locator(`#palette [data-type="${type}"] svg`);
   const picker=streams.locator(`[data-insert-type="${type}"] svg`);
   const icon=svg=>svg.evaluate(el=>({markup:el.innerHTML,stroke:getComputedStyle(el).stroke,fill:getComputedStyle(el).fill}));
   assert.notDeepEqual(await icon(picker),await icon(palette),'La barra usa icono técnico propio y la paleta conserva DWSIM');
 }
 await streams.getByRole('button',{name:'Corriente de materia',exact:true}).click();
 assert.equal(await nodes.count(),count+2);
 await toolbar.getByRole('button',{name:'Ejemplos',exact:true}).click();
 assert.equal(await page.locator('#examples-dialog').isVisible(),true);
});


test('Ventana de balances respeta motor Debian fijado en ventana principal',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 await page.evaluate(async()=>{
   document.body.dataset.sessionRole='admin';
   await selectCalculationEngine('debian');
 });
 await page.waitForFunction(()=>document.querySelector('#engine-current')?.textContent?.includes('Fijado · Debian'));
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
 const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('#results-popout').click()]);
 await popup.waitForFunction(()=>document.querySelector('#engine-current')?.textContent?.includes('Fijado · Debian')&&document.querySelector('#engine-current')?.textContent?.includes('cálculo: Debian'));
 assert.equal(await popup.locator('#engine-select').isDisabled(),true,'El motor solo se cambia en la ventana principal');
 assert.match(await popup.locator('#results').innerText(),/Balances|Entrada másica/);
 await page.evaluate(async()=>{await selectCalculationEngine('auto');});
 await popup.waitForFunction(()=>document.querySelector('#engine-select')?.value==='auto');
 assert.match(await popup.locator('#engine-current').innerText(),/Automático/);
 await popup.close();
});

test('Administración se abre desde el pie sin salir del editor',async t=>{
  const page=await browserPage(t,result,async page=>{
    await page.route('**/api/auth/me',route=>{
      const now=Math.floor(Date.now()/1000);
      return route.fulfill({json:{authenticated:true,role:'admin',server_time:now,expires_at:now+3600}});
    });
  },'simple');
  await page.setViewportSize({width:1034,height:710});
  const editorUrl=page.url();
  const mode=await page.locator('#workspace-view').boundingBox();
  const toolbar=await page.locator('.app-header .command-bar').boundingBox();
  assert.ok(mode && toolbar && mode.y+mode.height<=toolbar.y);
  await page.locator('footer #admin-nav-link').click();
  const dialog=page.locator('#admin-workspace');
  await dialog.frameLocator('iframe').getByRole('heading',{name:'Cursos',exact:true,level:1}).waitFor();
  assert.equal(page.url(),editorUrl);
  await dialog.getByRole('button',{name:'Cerrar Administración'}).click();
  assert.equal(await dialog.isVisible(),false);
});

test('Calcular propio, tema único y navegación integrada',async t=>{
  const page=await browserPage(t);
  assert.equal(await page.locator('#theme-toggle').count(),1);
  assert.equal(await page.locator('[data-toolbar-action="theme-toggle"]').count(),0);
  assert.equal(await page.locator('#calculate-button .calculate-play path').count(),2);
  assert.equal(await page.locator('#calculate-button.primary-calculate').count(),1);
  assert.equal(await page.locator('#view-menu [data-toolbar-action="fit-button"]').count(),0,'Vista no repite el encuadre de la barra');
  const admin=page.locator('#admin-nav-link');
  assert.equal(await admin.getAttribute('target'),null,'Administración no abre otra pestaña');
  const shortcut=page.locator('#theme-toggle');
  await shortcut.click();
  assert.equal(await page.locator('html').getAttribute('data-skin'),'dark');
  await shortcut.click();
  assert.equal(await page.locator('html').getAttribute('data-skin'),'light');
  await page.locator('#view-menu summary').click();
  const appearance=page.locator('#view-menu #appearance-select');
  assert(await appearance.isVisible());
  for (const [skin, theme] of [['dark','dark'], ['paper','light'], ['petrol','dark'], ['retro','dark']]) {
    await appearance.selectOption(skin);
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    assert.equal(await page.locator('html').getAttribute('data-skin'),skin);
  }
  await reloadCompleteEditor(page);
  assert.equal(await appearance.inputValue(),'retro');
  await page.locator('#workspace-view').click();
  assert.equal(await page.locator('html').getAttribute('data-skin'),'dark');
  assert(!await appearance.isVisible());
  await page.locator('#workspace-view').click();
  assert.equal(await page.locator('html').getAttribute('data-skin'),'retro');
  await shortcut.click();
  assert.equal(await appearance.inputValue(),'light');
  await page.goto(new URL('/admin.html',page.url()).href,{waitUntil:'networkidle'});
  assert.equal(await page.locator('#theme-toggle').count(),1);
  assert.equal(await page.locator('.admin-header-navigation a[href="/online"]').count(),1);
  await page.goto(new URL('/acceso.html',page.url()).href,{waitUntil:'networkidle'});
  assert.equal(await page.locator('.access-page > header').count(),0);
  assert(await page.getByRole('heading',{name:/^SimProX · Simulación de procesos/}).isVisible());
  assert(await page.getByLabel('Usuario',{exact:true}).isVisible());
  assert(await page.getByLabel('Clave',{exact:true}).isVisible());
  assert.equal(await page.locator('#access-form input').count(),2);
  assert.equal(await page.getByRole('link',{name:'Volver a la portada',exact:true}).getAttribute('href'),'/');
  await page.route('**/api/auth/login',async route=>{
    assert.deepEqual(route.request().postDataJSON(),{username:'lab-ind',password:'TEST-CLASS-CODE'});
    await route.fulfill({status:401,json:{error:'Credencial incorrecta o código vencido.'}});
  });
  await page.getByLabel('Usuario',{exact:true}).fill('lab-ind');
  await page.getByLabel('Clave',{exact:true}).fill('TEST-CLASS-CODE');
  await page.getByRole('button',{name:'Ingresar',exact:true}).click();
  await page.getByText('Credencial incorrecta o código vencido.').waitFor();

});

test('Explorador contextual: el lienzo permanece fijo al avanzar y ampliar detalle',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
 await page.locator('#process-explorer-open').click();
 const panel=page.locator('#process-explorer-panel'),next=page.locator('#process-explorer-next'),controls=page.locator('.diagram-toolbar .explorer-inline-controls');
 assert.equal(await controls.isVisible(),true);
 assert.equal(await page.locator('#canvas-wrap > #process-explorer-panel').count(),1);
 // Cada ícono queda dentro de su botón: la cruz de Cerrar y los controles de reproducción.
 for(const id of ['process-explorer-close','process-explorer-back','process-explorer-play','process-explorer-stop','process-explorer-next']){
   const inside=await page.locator('#'+id).evaluate(button=>{const b=button.getBoundingClientRect(),i=button.querySelector('svg').getBoundingClientRect();return i.width>0&&i.left>=b.left&&i.right<=b.right&&i.top>=b.top&&i.bottom<=b.bottom&&Math.abs((i.top+i.bottom)/2-(b.top+b.bottom)/2)<1.5;});
   assert.ok(inside,id+' muestra su ícono centrado dentro del botón');
 }
 const measure=()=>page.evaluate(()=>{
   const p=document.querySelector('#process-explorer-panel').getBoundingClientRect();
   const c=document.querySelector('#canvas-wrap').getBoundingClientRect();
   return {height:c.height,top:c.top,inside:p.left>=c.left-1&&p.top>=c.top-1&&p.right<=c.right+1&&p.bottom<=c.bottom+1,panelHeight:p.height};
 });
 const initial=await measure();
 assert.ok(initial.panelHeight>50);
 assert.equal(await panel.locator('math').count()>0,true,'Las ecuaciones usan MathML local');
 assert.equal(await panel.locator('.callout-resize').count(),1);
 assert.equal(await page.locator('#canvas-wrap > svg.explorer-leader.diagram-callout path.callout-leader').count(),1);
 assert.equal(await page.locator('#canvas-wrap > svg.explorer-leader circle.callout-tip').count(),1);
 const scale=panel.getByRole('button',{name:'Cambiar escala del texto'});
 await scale.click();
 assert.equal(await panel.evaluate(el=>el.style.getPropertyValue('--callout-scale')),'1.15');
 await panel.getByRole('button',{name:'Restablecer posición y tamaño'}).click();
 assert.equal(await panel.evaluate(el=>el.style.getPropertyValue('--callout-scale')),'1');
 const stable=async()=>{await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const now=await measure();assert.ok(Math.abs(now.height-initial.height)<1,'El alto del lienzo permanece fijo');assert.ok(Math.abs(now.top-initial.top)<1,'El lienzo no se desplaza');assert.ok(now.inside,'La tarjeta permanece dentro del lienzo');};
 await stable();
 for(let i=0;i<4&&await next.isEnabled();i++){await next.click();await stable();}
 await panel.locator('#process-explorer-expand').click();
 const details=panel.locator('#process-explorer-interpretation');
 assert.equal(await details.isVisible(),true);
 assert.equal(await details.getAttribute('open'),'');
 await stable();
 if(await next.isEnabled()){await next.click();await stable();}
 await panel.locator('#process-explorer-expand').click();
 assert.equal(await details.isVisible(),false);
 await stable();
 await panel.locator('#process-explorer-close').click();
 assert.equal(await panel.isVisible(),false);
 assert.equal(await controls.isVisible(),false);
});

test('SimProx 0.47.9: iconografía coherente y detalles informativos sin flechas nativas',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const equipment=page.locator('#toolbar-equipment>summary>svg');
 const streams=page.locator('#toolbar-streams>summary>svg');
 assert.equal(await equipment.count(),1);
 assert.equal(await streams.count(),1);
 assert.equal(await equipment.getAttribute('viewBox'),'0 0 24 24');
 assert.equal(await streams.getAttribute('viewBox'),'0 0 24 24');
 assert.equal(await equipment.getAttribute('stroke-width'),await streams.getAttribute('stroke-width'));
 assert.notEqual(await equipment.locator('path').getAttribute('d'),await streams.locator('path').getAttribute('d'));
 await page.locator('#toolbar-streams>summary').click();
 const menu=page.locator('#toolbar-streams .menu-panel');
 assert.equal(await menu.locator('[data-insert-type="MaterialStream"]>svg').count(),1);
 assert.equal(await menu.locator('[data-insert-type="EnergyStream"]>svg').count(),1);
 assert.notEqual(await menu.locator('[data-insert-type="MaterialStream"]>svg path').getAttribute('d'),
   await menu.locator('[data-insert-type="EnergyStream"]>svg path').getAttribute('d'));
 await page.keyboard.press('Escape');
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
 const details=page.locator('.component-balances').first();
 assert.equal(await details.count(),1);
 const summary=details.locator('summary');
 assert.ok(await summary.evaluate(el=>getComputedStyle(el).listStyleType==='none'));
 assert.equal(await summary.evaluate(el=>getComputedStyle(el,'::before').backgroundSize),'7px 1px, 1px 7px, auto');
 await summary.click();
 assert.equal(await details.getAttribute('open'),'');
 assert.equal(await summary.evaluate(el=>getComputedStyle(el,'::before').backgroundSize),'7px 1px, 0px 0px, auto');
 const controls=page.locator('.app-menu>summary');
 assert.equal(await controls.first().evaluate(el=>getComputedStyle(el).listStyleType),'none');
 await page.route('**/api/auth/me',route=>route.fulfill({json:{authenticated:true,role:'admin'}}));
 await page.goto(new URL('/admin.html',page.url()).href,{waitUntil:'networkidle'});
 await page.locator('#admin-services > summary').click();
 const history=page.locator('.services-history').first();
 assert.equal(await history.locator('summary').evaluate(el=>getComputedStyle(el,'::before').backgroundSize),'7px 1px, 1px 7px, auto');
 await history.locator('summary').click();
 assert.equal(await history.locator('summary').evaluate(el=>getComputedStyle(el,'::before').backgroundSize),'7px 1px, 0px 0px, auto');
});

test('Catálogo: acceso a nombres posteriores a C y carga paginada',async t=>{
 const page=await browserPage(t);
 await page.locator('#file-menu>summary').click();
 await page.locator('#new-project-button').click();
 const list=page.locator('#new-component-list');
 assert.equal(await list.locator('[data-new-add="Water"]').count(),1,'Water aparece sin buscar');
 assert.equal(await list.locator('[data-new-add="Methane"]').count(),1,'Los compuestos frecuentes son accesibles de entrada');
 assert.equal(await list.locator('.compound-option').count(),35,'La primera página tiene 35 resultados');
 assert.equal(await list.locator('#new-compounds-more').count(),1,'Existe navegación para el resto del catálogo');
 await list.locator('#new-compounds-more').click();
 assert.equal(await list.locator('.compound-option').count(),70);
 await page.locator('#new-component-search').fill('Water');
 assert.equal(await list.locator('[data-new-add="Water"]').count(),1);
 assert.match(await page.locator('#new-component-count').textContent(),/compuestos disponibles/);
});
test('Simple guiado: nuevo proyecto con fluido tipo y cambio de fluido en Compuestos y modelo',async t=>{
 const page=await browserPage(t,result,undefined,'simple');
 await page.locator('#file-menu>summary').click();
 await page.locator('#new-project-button').click();
 const dialog=page.locator('#new-project-dialog');
 assert.equal(await dialog.getAttribute('data-fluid'),'agua','Agua viene elegida');
 assert.equal(await page.locator('#new-catalog').isVisible(),false,'El catálogo no se muestra en Simple');
 assert.equal(await page.locator('#create-project').isEnabled(),true);
 await dialog.locator('[data-fluid-choice="otro"]').click();
 assert.equal(await page.locator('#new-catalog').isVisible(),true,'«Otro…» muestra el catálogo y el modelo');
 assert.equal(await page.locator('#create-project').isEnabled(),false);
 await dialog.locator('[data-fluid-choice="agua-etanol"]').click();
 await page.locator('#create-project').click();
 assert.deepEqual(JSON.parse(await page.evaluate(()=>JSON.stringify({c:graph.compounds,m:graph.model}))),{c:['Water','Ethanol'],m:'NRTL'});
 await page.locator('#simple-compounds').click();
 assert.match(await page.locator('#fluid-current').textContent(),/Agua y etanol/);
 assert.equal(await page.locator('#compounds-catalog').isVisible(),false);
 await page.locator('#fluid-options [data-fluid-choice="aire"]').click();
 assert.deepEqual(JSON.parse(await page.evaluate(()=>JSON.stringify({c:graph.compounds,m:graph.model}))),{c:['Nitrogen','Oxygen'],m:'Peng-Robinson (PR)'});
 await page.locator('#compounds-dialog .dialog-done').click();
 await page.keyboard.press('Alt+Shift+V');
 await page.locator('#file-menu>summary').click();
 await page.locator('#new-project-button').click();
 assert.equal(await page.locator('#new-fluid').isVisible(),false,'Avanzado no muestra los fluidos tipo');
 assert.equal(await page.locator('#new-catalog').isVisible(),true);
});
test('Los divisores de panel son descubribles sin desplazar su mecanismo',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const splitter=page.locator('.equipment-panel .panel-resizer');
 assert.equal(await splitter.getAttribute('role'),'separator');
 assert.equal(await splitter.getAttribute('aria-orientation'),'vertical');
 assert.match(await splitter.evaluate(el=>getComputedStyle(el,'::after').content),/""/);
 const results=page.locator('#results-resizer');
 assert.equal(await results.getAttribute('role'),'separator');
 assert.match(await results.evaluate(el=>getComputedStyle(el,'::after').content),/""/);
});


test('Ventanas laterales: separador horizontal regula altura y se restablece',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const right=page.locator('.sim-cad-slot[data-edge="right"]');
 const inspector=right.locator(':scope > .inspector-panel');
 const balances=right.locator(':scope > #results-panel');
 const splitter=right.locator(':scope > .sim-cad-stack-splitter');
 assert.equal(await splitter.count(),1,'Hay separador interno entre Propiedades y Balances');
 assert.equal(await splitter.getAttribute('aria-orientation'),'horizontal');
 const before=await inspector.evaluate(el=>el.getBoundingClientRect().height);
 const width=await right.evaluate(el=>el.getBoundingClientRect().width);
 await splitter.focus();
 await page.keyboard.press('ArrowDown');
 const after=await inspector.evaluate(el=>el.getBoundingClientRect().height);
 assert.ok(after>before+3,'La primera ventana aumenta su altura con flecha abajo');
 assert.ok(Math.abs((await right.evaluate(el=>el.getBoundingClientRect().width))-width)<1,'No cambia el ancho de columna');
 assert.ok(await balances.evaluate(el=>el.getBoundingClientRect().height)>80);
 await splitter.dblclick();
 const a=await inspector.evaluate(el=>el.getBoundingClientRect().height);
 const b=await balances.evaluate(el=>el.getBoundingClientRect().height);
 assert.ok(Math.abs(a-b)<4,'Doble clic reparte la altura en partes iguales');
});

test('Tanque: el módulo didáctico genera curva propia sin llamar al gateway de simulación',async t=>{
 const page=await browserPage(t);
 const tankExample=await load('../../site/examples/TankWater.json');
 await openProject(page,tankExample);
 let simulations=0;
 page.on('request',req=>{if(new URL(req.url()).pathname==='/api/simulate')simulations++;});
 await page.locator('#diagram [data-node="tank"]').click();
 await page.locator('#inspector [data-tank-dynamic="tank"]').click();
 const dialog=page.locator('#tank-dynamics-dialog');
 assert.equal(await dialog.isVisible(),true);
 assert.match(await dialog.locator('#tank-dynamic-hint').innerText(),/independiente de DWSIM|no usa DWSIM/);
 await dialog.locator('#tank-dynamic-calculate').click();
 assert.equal(await dialog.locator('#tank-dynamic-result').isVisible(),true);
 assert.ok(await dialog.locator('#tank-dynamic-chart path').count()>0);
 assert.match(await dialog.locator('#tank-dynamic-status').innerText(),/Residuo de masa/);
 assert.equal(simulations,0,'Este prototipo no debe invocar DWSIM');
 const csv=await download(page,()=>dialog.locator('#tank-dynamic-download').click());
 assert.match(csv.bytes.toString('utf8'),/Didáctico SimProx \(no DWSIM\)/);
 await page.keyboard.press('Escape');
 assert.equal(await dialog.isVisible(),false);
});

test('Ejemplo 20: Outlet y tanque muestran la corrida dinámica en Vista Completa',async t=>{
  const page=await browserPage(t);
  await page.route('**/api/dynamics/capabilities',route=>route.fulfill({json:{supported:true}}));
  await page.route('**/api/dynamics/tank',route=>route.fulfill({json:{
    source:'dwsim-mcp-dynamics',
    points:[{time_s:0,level_m:0,outlet_kg_s:0},{time_s:600,level_m:.333,outlet_kg_s:8.4}]
  }}));
  await openProject(page,await load('../../site/examples/TankFillingDynamic.json'));
  await page.locator('#calculate-button').click();
  await page.waitForFunction(()=>document.querySelector('#calculation-state').textContent==='Resultados dinámicos vigentes');
  await page.evaluate(()=>document.querySelector('#diagram [data-node="out"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
  const inspector=page.locator('#inspector');
  assert.match(await inspector.innerText(),/Caudal másico calculado/);
  assert.match(await inspector.innerText(),/8[,.]4/);
  assert.doesNotMatch(await inspector.innerText(),/Sin resultados vigentes/);
  await page.evaluate(()=>document.querySelector('#diagram [data-node="tank"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
  assert.match(await inspector.innerText(),/Nivel calculado/);
});

test('Dinámica DWSIM MCP: curva real identificada y CSV diferente del didáctico',async t=>{
 const page=await browserPage(t);
 await page.route('**/api/dynamics/capabilities',async route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({supported:true,missing_tools:[]})}));
 let realRequests=0;
 await page.route('**/api/dynamics/tank',async route=>{
   realRequests++;
   const body=route.request().postDataJSON();
   assert.equal(body.capacity_m3,5);
   assert.equal(route.request().headers()['x-sim-engine'],'windows');
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
     source:'dwsim-mcp-dynamics',model:'DWSIM · integración temporal real',
     assumptions:'Serie real de DWSIM; volumen calculado a partir del nivel.',
     points:[{time_s:0,volume_m3:0,level_m:0,fill_pct:0,inlet_m3_s:.01,outlet_m3_s:0,outlet_kg_s:0},
       {time_s:60,volume_m3:.23,level_m:.23,fill_pct:4.6,inlet_m3_s:.01,outlet_m3_s:.0084,outlet_kg_s:8.4},
       {time_s:600,volume_m3:.333,level_m:.333,fill_pct:6.66,inlet_m3_s:.01,outlet_m3_s:.01,outlet_kg_s:10}]
   })});
 });
 const tank=await load('../../site/examples/TankWater.json');
 await openProject(page,tank);
 await page.locator('#diagram [data-node="tank"]').click();
 await page.locator('#inspector [data-tank-dynamic="tank"]').click();
 const dialog=page.locator('#tank-dynamics-dialog');
 await page.waitForFunction(()=>document.querySelector('#tank-dynamic-source option[value="dwsim"]')?.disabled===false);
 assert.equal(await dialog.locator('#tank-dynamic-source').inputValue(),'dwsim');
 await dialog.locator('#tank-dynamic-calculate').click();
 await dialog.locator('#tank-dynamic-result').waitFor();
 assert.equal(realRequests,1);
 assert.match(await dialog.locator('#tank-dynamic-status').innerText(),/DWSIM/);
 assert.ok(await dialog.locator('#tank-dynamic-chart path').count()>0);
 const exported=await download(page,()=>dialog.locator('#tank-dynamic-download').click());
 assert.match(exported.bytes.toString('utf8'),/DWSIM MCP · integración dinámica real/);
 assert.doesNotMatch(exported.bytes.toString('utf8'),/Modelo;Didáctico SimProx/);
 await page.locator('#charts-from-tank').click();
 await page.locator('#charts-content').waitFor();
 assert.equal(await page.locator('#charts-model-section').isVisible(),false);
 assert.equal(await page.locator('#charts-format').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#charts-dataset').inputValue(),'dynamic');
 assert.equal(await page.locator('#charts-x').inputValue(),'time_s');
 assert.equal(await page.locator('#charts-y').inputValue(),'level_m');
 await page.locator('#charts-y2').selectOption('outlet_kg_s');assert.equal(await page.locator('#charts-svg [data-axis=right]').count(),1);for(const [fmt,signature] of [['png','89504e47'],['jpg','ffd8ff']]){const file=await download(page,()=>page.locator('#charts-export-'+fmt).click()).catch(async error=>{throw new Error('Exportación '+fmt+': '+await page.locator('#charts-error').textContent(),{cause:error});});assert.ok(file.bytes.toString('hex').startsWith(signature));assert.ok(file.name.endsWith('.'+fmt));if(fmt==='png'){assert.equal(file.bytes.readUInt32BE(16),1570);assert.equal(file.bytes.readUInt32BE(20),1180);}}await page.locator('#charts-y2').selectOption('');assert.equal(await page.locator('#charts-svg [data-axis=right]').count(),0);
 assert.match(await page.locator('#charts-source').innerText(),/3 registros/);
 assert.ok(await page.locator('#charts-svg circle').count()>=3);
 await page.locator('#charts-data-details summary').click();
 assert.equal(await page.locator('#charts-data-table tbody tr').count(),3);
 await page.locator('#charts-zoom-in').click();
 assert.notEqual(await page.locator('#charts-svg').getAttribute('viewBox'),'0 0 785 590');
 await page.locator('#charts-fit').click();
 assert.equal(await page.locator('#charts-svg').getAttribute('viewBox'),'0 0 785 590');
 assert.equal(await page.locator('.charts-body').evaluate(el=>getComputedStyle(el).overflowY),'auto');
 await page.locator('#charts-close').click();
 await page.locator('#charts-open').click();
 assert.equal(await page.locator('#charts-dataset').inputValue(),'dynamic');
 assert.equal(realRequests,1);
 await page.locator('#charts-close').click();
});

 test('Gráficas: cálculo estacionario alimenta ejes XY e importación independiente',async t=>{
 const page=await browserPage(t);await openProject(page,example);await page.locator('#calculate-button').click();await page.waitForFunction(()=>document.querySelector('#calculation-state').textContent==='Resultados vigentes');assert.equal(await page.locator('#charts-dialog').isVisible(),false);await page.locator('#charts-open').click();await page.locator('#charts-content').waitFor();assert.equal(await page.locator('#charts-dialog').getAttribute('data-sim-cad-mode'),'float');assert.equal(await page.locator('#charts-dialog').isVisible(),true);await page.waitForFunction(()=>getComputedStyle(document.querySelector('#calculate-button')).backgroundColor==='rgb(35, 115, 68)');await page.locator('#charts-dialog .sim-cad-position').selectOption('float');assert.equal(await page.locator('#charts-dialog').getAttribute('data-sim-cad-mode'),'float');await page.locator('#charts-dialog .sim-cad-position').selectOption('bottom');assert.equal(await page.locator('#charts-dialog').getAttribute('data-sim-cad-mode'),'bottom');assert.equal(await page.locator('#charts-y').inputValue(),'temperature');assert.match(await page.locator('#charts-svg').innerHTML(),/Temperatura/);await page.locator('#charts-x').selectOption('mass');assert.match(await page.locator('#charts-svg').innerHTML(),/Caudal másico/);await page.getByText('Importar o ingresar datos',{exact:true}).click();await page.locator('#charts-paste').fill('Tiempo [s];Concentración [mol/L]\\n0;1\\n5;0,5'.replaceAll('\\n','\n'));await page.locator('#charts-load-data').click();assert.equal(await page.locator('#charts-dataset').inputValue(),'manual');assert.match(await page.locator('#charts-svg').innerHTML(),/Concentración/);await page.keyboard.press('Escape');
});

 test('Gráficas: abrir sin cálculo, recuperar vista solo diagrama y posición guardada',async t=>{const page=await browserPage(t);await openProject(page,example);await page.locator('#charts-open').click();await page.locator('#charts-empty').waitFor({state:'visible'});assert.equal(await page.locator('#charts-dialog').getAttribute('data-sim-cad-mode'),'float');assert.equal(await page.locator('#charts-open').getAttribute('aria-pressed'),'true');await page.locator('#charts-open').click();assert.equal(await page.locator('#charts-dialog').isVisible(),false);await page.locator('#charts-open').click();assert.equal(await page.locator('#charts-open-error').isVisible(),false);await page.locator('#charts-close').click();await page.locator('#diagram-focus').click();await page.locator('#charts-open').click();await page.locator('#charts-empty').waitFor({state:'visible'});assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('diagram-focus')),false);await page.locator('#charts-close').click();await page.evaluate(()=>{const k='sim-dock-layout-cad-v3',v=JSON.parse(localStorage.getItem(k)||'{}');v.chartsFloatingV1=true;v.charts={mode:'float',lastDock:'bottom',box:{x:99999,y:99999,w:650,h:450}};localStorage.setItem(k,JSON.stringify(v));});await reloadCompleteEditor(page);await openProject(page,example);await openChartsFromTools(page);await page.locator('#charts-empty').waitFor({state:'visible'});const b=await page.locator('#charts-dialog').boundingBox();assert.ok(b.x>=0&&b.y>=0&&b.width>100&&b.height>100);});

test('Ejemplo 20: Calcular principal integra tiempo sin POST estacionario',async t=>{
const page=await browserPage(t);
await page.locator('#charts-open').click();
const charts=page.locator('#charts-dialog');
await charts.getByRole('combobox',{name:"Posición de Gráficas"}).selectOption('top');
assert.equal(await charts.getAttribute('data-sim-cad-mode'),'top');
await page.locator('#charts-close').click();
let steady=0,dynamic=0;await page.route('**/api/simulate',r=>{steady++;return r.abort();});await page.route('**/api/dynamics/capabilities',r=>r.fulfill({json:{supported:true}}));await page.route('**/api/dynamics/tank',r=>{dynamic++;const p=r.request().postDataJSON();assert.equal(p.duration_s,600);assert.equal(p.step_s,5);assert.equal(p.capacity_m3,2);assert.equal(p.feed_mass_flow_kg_s,10);return r.fulfill({json:{source:'dwsim-mcp-dynamics',points:[{time_s:0,level_m:0},{time_s:5,level_m:.1},{time_s:600,level_m:.33}]}});});await openProject(page,await load('../../site/examples/TankFillingDynamic.json'));assert.equal(await page.locator('#simulation-regime').inputValue(),'dynamic');await page.locator('#calculate-button').click();await page.locator('#charts-content').waitFor();assert.equal(steady,0);assert.equal(dynamic,1);
assert.equal(await charts.getAttribute('data-sim-cad-mode'),'float');
const panel=await charts.boundingBox();
assert.ok(panel.width/panel.height<1.25);
assert.equal(await page.locator('#charts-svg').getAttribute('viewBox'),'0 0 785 590');
assert.equal(await page.locator('#charts-x').inputValue(),'time_s');assert.equal(await page.locator('#charts-y').inputValue(),'level_m');await page.waitForFunction(()=>document.querySelector('#calculate-button').dataset.state==='valid');assert.equal(await page.locator('#charts-dataset').inputValue(),'dynamic');
await page.locator('#charts-close').click();
await page.evaluate(()=>{
  globalThis.SimChartWorkspace={...globalThis.SimChartWorkspace,accept:()=>{throw Error('Gráficas no disponible');}};
});
await page.locator('#calculate-button').click();
await page.waitForFunction(()=>document.querySelector('#calculate-button').dataset.state==='valid');
assert.equal(dynamic,2);
assert.match(await page.locator('#results [data-results-content="balances"]').innerText(),/0,33 m/);
await page.locator('#dynamic-settings').click();await page.locator('#dynamic-parameters input[name=duration_s]').fill('300');await page.locator('#dynamic-settings-form button[type=submit]').click();assert.equal(await page.locator('#calculate-button').getAttribute('data-state'),'stale');assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lemeit-process-v1')).simulation.parameters.duration_s),300);});

test('Gráficas conserva el formato al descargar, guardar en nube y reabrir un proyecto',async t=>{
  const page=await browserPage(t);
  let role='admin';
  await page.route('**/api/auth/me',route=>route.fulfill({json:{
    authenticated:true,role,student_name:role==='student'?'Alumno de prueba':null,class_name:'Clase de prueba'
  }}));
  await page.route('**/api/dynamics/capabilities',route=>route.fulfill({json:{supported:true}}));
  let runs=0;
  await page.route('**/api/dynamics/tank',route=>{
    runs++;
    return route.fulfill({json:{
      source:'dwsim-mcp-dynamics',points:[{time_s:0,level_m:0,outlet_kg_s:0},{time_s:5,level_m:.2,outlet_kg_s:7}]
    }});
  });
  const id='10000000-0000-4000-8000-000000000000';
  let saved;
  await page.route('**/api/projects',route=>{
    if(route.request().method()==='POST'){
      const {graph}=route.request().postDataJSON();
      saved={id,title:graph.title,graph,revision:1,updated_at:1};
      return route.fulfill({status:201,json:{id,revision:1}});
    }
    return route.fulfill({json:{projects:saved?[saved]:[]}});
  });
  await page.route('**/api/projects/'+id,route=>{
    if(route.request().method()==='PUT'){
      saved={...saved,graph:route.request().postDataJSON().graph,revision:2};
      return route.fulfill({json:{id,revision:2}});
    }
    return route.fulfill({json:{project:saved}});
  });
  await reloadCompleteEditor(page);
  await openProject(page,await load('../../site/examples/TankFillingDynamic.json'));
  await page.locator('#calculate-button').click();
  await page.locator('#charts-content').waitFor();
  await page.locator('#charts-y2').selectOption('outlet_kg_s');
  await page.locator('#charts-format summary').click();
  await page.locator('#charts-subtitle-mode').selectOption('custom');
  await page.locator('#charts-subtitle').fill('Ensayo de llenado');
  await page.locator('[data-palette="charts-color2"][data-color="#287a61"]').click();
  await page.locator('#charts-width2').selectOption('3');
  await page.locator('#charts-close').click();

  await page.locator('#file-menu summary').click();
  const file=await download(page,()=>page.locator('#save-button').click());
  assert.match(file.name,/^20-Tanque.*\.json$/u);
  const graph=JSON.parse(file.bytes);
  assert.equal(graph.chart_settings.dynamic.subtitle,'Ensayo de llenado');
  assert.equal(graph.chart_settings.dynamic.y2,'outlet_kg_s');
  assert.equal(graph.chart_settings.dynamic.color2,'#287a61');
  assert.equal(graph.chart_settings.dynamic.width2,'3');
  role='student';
  await reloadCompleteEditor(page);
  await openProject(page,file.bytes);
  assert.equal(await page.locator('#project-backups').getAttribute('hidden'),'');
  const [cloudSave]=await Promise.all([
    page.waitForRequest(request=>new URL(request.url()).pathname==='/api/projects'&&request.method()==='POST'),
    page.getByRole('button',{name:'Guardar proyecto en nube',exact:true}).click()
  ]);
  assert.deepEqual(cloudSave.postDataJSON().graph.chart_settings,graph.chart_settings);

  await reloadCompleteEditor(page);
  await page.locator('#cloud-open-toolbar').click();
  await page.locator('#cloud-project-list').getByRole('button',{name:'Abrir'}).click();
  await page.locator('#charts-content').waitFor();
  assert.equal(runs,1);
  assert.equal(graph.saved_run.data.points[1].outlet_kg_s,7);
  assert.deepEqual(cloudSave.postDataJSON().graph.saved_run,graph.saved_run);
  await page.locator('#charts-close').click();
  const tankResults=page.locator('#results [data-results-content="balances"]');
  assert.match(await tankResults.innerText(),/0,2 m/);
  await page.locator('[data-results-view="streams"]').click();
  const streamResults=page.locator('#results [data-results-content="streams"]');
  assert.match(await streamResults.innerText(),/7 kg\/s/);
  assert.match(await streamResults.innerText(),/Última muestra · 5 s/);
  await page.locator('#charts-open').click();
  assert.equal(await page.locator('#charts-y2').inputValue(),'outlet_kg_s');
  assert.equal(await page.locator('#charts-subtitle').inputValue(),'Ensayo de llenado');
  assert.equal(await page.locator('#charts-color2').inputValue(),'#287a61');
  assert.equal(await page.locator('#charts-width2').inputValue(),'3');
  assert.equal(await page.locator('#calculate-button').getAttribute('data-state'),'valid');
  await page.locator('#charts-format summary').click();
  const [autosave]=await Promise.all([
    page.waitForRequest(request=>request.url().endsWith('/api/projects/'+id)&&request.method()==='PUT'),
    page.locator('#charts-subtitle').fill('Ensayo corregido')
  ]);
  assert.equal(autosave.postDataJSON().graph.chart_settings.dynamic.subtitle,'Ensayo corregido');
});

test('Resultados estacionarios guardados vuelven a abrirse sin recalcular',async t=>{
  const page=await browserPage(t);
  let requests=0;
  await page.route('**/api/simulate',route=>{
    requests++;
    assert.equal(route.request().postDataJSON().saved_run,undefined);
    return route.fulfill({contentType:'application/json',body:result});
  });
  await openProject(page,example);
  await page.locator('#calculate-button').click();
  await page.waitForFunction(()=>document.querySelector('#calculate-button').dataset.state==='valid');
  const saved=await page.evaluate(()=>localStorage.getItem('lemeit-process-v1'));
  assert.equal(JSON.parse(saved).saved_run.regime,'steady');
  await reloadCompleteEditor(page);
  await openProject(page,Buffer.from(saved));
  await page.waitForFunction(()=>document.querySelector('#calculate-button').dataset.state==='valid');
  assert.ok(await page.locator('#results .stream-result').count());
  await page.locator('#charts-open').click();
  await page.locator('#charts-content').waitFor();
  assert.equal(requests,1);
});

test('Ejemplo 14 grafica los estados y el modelo de compresión',async t=>{
  const fixture=JSON.parse(await load('../../docs/validation/compressor-0.24.0-windows.json'));
  const page=await browserPage(t,JSON.stringify(fixture.cases['75'].result));
  await openProject(page,await load('../../site/examples/CompressorNitrogen.json'));
  await page.locator('#calculate-button').click();
  await page.waitForFunction(()=>document.querySelector('#calculate-button').dataset.state==='valid');
  assert.equal(await page.locator('#charts-dialog').getAttribute('data-sim-cad-mode'),'float');
  await page.locator('#charts-content').waitFor();
  assert.equal(await page.locator('#charts-x').inputValue(),'specificVolume');
  assert.equal(await page.locator('#charts-y').inputValue(),'pressure');
  assert.equal(await page.locator('#charts-error').textContent(),'');
  assert.ok(await page.locator('#charts-svg circle').count()>=2);
  const stateLabels=await page.locator('#charts-svg [data-chart-point-label]').allTextContents();
  assert.deepEqual(stateLabels,['Nitrógeno entrada','Nitrógeno comprimido']);
  await page.locator('#charts-model-section summary').click();
  await page.locator('#charts-model-run').click();
  assert.equal(await page.locator('#charts-model-error').textContent(),'');
  assert.equal(await page.locator('#charts-error').textContent(),'');
  assert.equal(await page.locator('#charts-dataset').inputValue(),'model');
  assert.ok(await page.locator('#charts-svg path').count());
});

test('El margen invisible de un símbolo permite arrastrarlo y el cursor se restablece',async t=>{
  const page=await browserPage(t);
  await openProject(page,example);
  const equipment=page.locator('.equipment-node').first();
  const svg=page.locator('#diagram');
  const point=await equipment.locator('.equipment-hit').evaluate(rect=>
    new DOMPoint(-3,0).matrixTransform(rect.getScreenCTM()).toJSON());
  const before=await equipment.getAttribute('transform');
  await page.mouse.move(point.x,point.y);
  assert.equal(await page.evaluate(({x,y})=>getComputedStyle(document.elementFromPoint(x,y)).cursor,point),'grab');
  await page.mouse.down();
  assert.match(await svg.getAttribute('class'),/object-dragging/);
  await page.mouse.move(point.x+24,point.y+18,{steps:4});
  await page.mouse.up();
  assert.notEqual(await equipment.getAttribute('transform'),before);
  assert.doesNotMatch(await svg.getAttribute('class')||'',/object-dragging/);
  assert.equal(await svg.locator('.stream-hit').first().evaluate(el=>getComputedStyle(el).vectorEffect),'non-scaling-stroke');
});


test('Desktop avisa tras calcular y guarda la última corrida antes de cerrar',async t=>{
  const page=await browserPage(t,result,async page=>{
    await page.route('**/desktop-mode.js',route=>route.fulfill({
      contentType:'application/javascript',
      body:"globalThis.SimDesktop=true;globalThis.SimDesktopEngine='windows';"
    }));
  });
  page.setDefaultTimeout(10000);
  assert.equal(await page.evaluate(()=>globalThis.SimDesktop),true);
  const closeProject=()=>page.locator('#close-project-button').evaluate(button=>button.click());
  await openProject(page,example);
  await closeProject();
  const warning=page.locator('#desktop-unsaved-dialog');
  assert.equal(await warning.isVisible(),false);
  await openProject(page,example);
  await page.locator('#calculate-button').click();
  await page.waitForFunction(()=>document.querySelector('#calculation-state').textContent==='Resultados vigentes');
  await closeProject();
  const canceled=warning.evaluate(dialog=>new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true})));
  await warning.getByRole('button',{name:'Cancelar'}).click();
  await canceled;
  assert.equal(await warning.isVisible(),false);
  assert.ok(await page.locator('#diagram .node').count());
  await closeProject();
  const save=warning.getByRole('button',{name:'Guardar en biblioteca y cerrar'});
  await page.evaluate(()=>{
    const setItem=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='sim-project-library-v1'){
        Storage.prototype.setItem=setItem;
        throw new DOMException('Biblioteca llena','QuotaExceededError');
      }
      return setItem.call(this,key,value);
    };
  });
  await save.click();
  assert.match(await page.locator('#desktop-unsaved-error').innerText(),/No se pudo guardar/);
  assert.ok(await warning.isVisible());
  assert.ok(await page.locator('#diagram .node').count());
  await save.click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('sim-project-library-v1')));
  assert.ok(saved,await page.locator('#desktop-unsaved-error').textContent());
  await page.waitForFunction(()=>!document.querySelector('#diagram .node'));
  assert.equal(saved.length,1);
  assert.equal(saved[0].graph.saved_run.regime,'steady');
  assert.ok(Object.keys(saved[0].graph.saved_run.data.streams).length);
  await page.locator('#local-projects-open').evaluate(button=>button.click());
  await page.locator('#local-project-list').getByRole('button',{name:'Abrir',exact:true}).click();
  assert.equal(await page.locator('#result-validity').getAttribute('data-state'),'valid');
  await closeProject();
  assert.equal(await warning.isVisible(),false);
  await page.waitForFunction(()=>!document.querySelector('#diagram .node'));
});

test('Ejemplos: contraste de categorías en ambos temas',async t=>{
 const page=await browserPage(t);
 for(const theme of ['light','dark']){
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   await page.locator('#examples-menu > summary').click();
   const color=await page.locator('#examples-quick-menu .examples-category > summary').first().evaluate(el=>{
     const s=getComputedStyle(el),a=document.createElement('span');a.style.color='var(--spx-text)';a.style.backgroundColor='var(--spx-surface)';el.append(a);const ref=getComputedStyle(a),ok=s.color===ref.color&&s.backgroundColor===ref.backgroundColor;a.remove();return ok;
   });
   assert.ok(color,'Las categorías usan los colores de superficie y texto del tema '+theme);
   await page.locator('#examples-menu > summary').click();
 }
});
test('Desktop: las categorías de Ejemplos comparten el fondo de los menús',async t=>{
 const page=await browserPage(t);
 await page.locator('body').evaluate(body=>body.classList.add('sim-desktop','desktop-custom-frame'));
 for(const theme of ['light','dark']){
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   await page.locator('#file-menu > summary').click();
   const menuBackground=await page.locator('#file-menu > .menu-panel').evaluate(el=>getComputedStyle(el).backgroundColor);
   await page.locator('#file-menu > summary').click();
   await page.locator('#examples-menu > summary').click();
   const category=page.locator('#examples-quick-menu .examples-category > summary').first();
   assert.equal(await category.evaluate(el=>getComputedStyle(el).backgroundColor),menuBackground,theme);
   await page.locator('#examples-menu > summary').click();
 }
});
for(const desktop of [false,true]){
 test(`Barra fija y adaptable en ${desktop?'Desktop':'Online'}`,async t=>{
  const page=await browserPage(t,result,async page=>{
    if(desktop)await page.route('**/desktop-mode.js',route=>route.fulfill({contentType:'text/javascript',body:"globalThis.SimDesktop=true;globalThis.SimDesktopEngine='debian';"}));
    await page.addInitScript(()=>{
      localStorage.setItem('sim-toolbar-widths-v1','{"project-tools":650}');
      localStorage.setItem('sim-toolbar-floating-v1','{"simulation-tools":{"x":640,"y":480,"width":200}}');
    });
  });
  const groups=page.locator('.command-bar > .command-group');
  assert.deepEqual(await groups.evaluateAll(els=>els.map(el=>el.classList[1])),
    ['file-tools','project-tools','simulation-tools','drawing-tools','zoom-controls','portal-tools']);
  assert.equal(await page.locator('.toolbar-grip,.toolbar-resize,.toolbar-floating,#toolbar-layout-reset').count(),0);
  await page.setViewportSize({width:800,height:750});
  const bar=await page.locator('.command-bar').boundingBox();
  const calculate=await page.locator('#calculate-button').boundingBox();
  const drawing=await page.locator('.drawing-tools').boundingBox();
  assert.ok(calculate.y>=bar.y&&calculate.y+calculate.height<=bar.y+bar.height);
  assert.ok(calculate.y<drawing.y||calculate.x<drawing.x,'Calcular precede a Diagrama');
  assert.ok(await groups.evaluateAll(els=>els.every(el=>el.getBoundingClientRect().right<=window.innerWidth)));
  if(desktop){
    await page.keyboard.press('F1');
    await page.locator('#desktop-help-dialog').getByText('Barra y paneles',{exact:true}).waitFor();
  }
 });
}

test('Desktop: Ctrl+S confirms a .sim copy only after a successful native write',async t=>{
 const page=await browserPage(t,result,async page=>{
   await page.route('**/desktop-mode.js',route=>route.fulfill({contentType:'text/javascript',body:"globalThis.SimDesktop=true;globalThis.SimDesktopEngine='debian';"}));
   await page.addInitScript(()=>{
     globalThis.saveRequests=[];
     globalThis.__TAURI__={core:{invoke:async (command,args)=>{
       globalThis.saveRequests.push({command,...args});
       if(globalThis.saveOutcome==='error')throw new Error('Carpeta sin permiso');
       return globalThis.saveOutcome||null;
     }}};
   });
 });
 await openProject(page,example);
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#calculation-state').textContent==='Resultados vigentes');
 const notice=page.locator('#notice');
 const previous=await notice.textContent();
 await page.keyboard.press('Control+s');
 await page.waitForFunction(()=>globalThis.saveRequests.length===1);
 assert.equal(await notice.textContent(),previous);
 const request=await page.evaluate(()=>globalThis.saveRequests[0]);
 assert.equal(request.command,'save_project_copy');
 assert.match(request.filename,/\.sim$/);
 const copy=JSON.parse(request.contents);
 assert.ok(copy.nodes.length>0&&copy.saved_run);

 await page.evaluate(()=>{globalThis.saveOutcome='error';});
 await page.keyboard.press('Control+s');
 await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Carpeta sin permiso'));
 await page.evaluate(()=>{globalThis.saveOutcome='/home/alumno/Proceso.sim';});
 await page.locator('#cloud-save-toolbar').click();
 await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('/home/alumno/Proceso.sim'));
});

test('Desktop: Abrir usa el selector nativo y Exportar PDF confirma el archivo escrito',async t=>{
 const page=await browserPage(t,result,async page=>{
   await page.route('**/desktop-mode.js',route=>route.fulfill({contentType:'text/javascript',body:"globalThis.SimDesktop=true;globalThis.SimDesktopEngine='debian';"}));
   await page.addInitScript(contents=>{
     globalThis.__TAURI__={core:{invoke:async(command,args)=>{
       if(command==='open_project'&&!args.fromLaunch)return contents;
       if(command==='save_pdf'){
         globalThis.pdfSignature=String.fromCharCode(...args.contents.slice(0,5));
         return '/home/alumno/'+args.filename;
       }
       throw new Error('Comando inesperado: '+command);
     }}};
   },example.toString());
 });
 await page.keyboard.press('Control+o');
 await page.locator('#diagram .node').first().waitFor();
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#calculation-state').textContent==='Resultados vigentes');
 await page.locator('#file-menu > summary').click();
 await page.locator('#report-pdf-menu').click();
 await page.locator("#diagram-export-dialog [name=paper]").selectOption("a3");
 await page.getByRole('button',{name:'Guardar PDF…',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('#diagram-export-submit').disabled);
 assert.match(await page.locator('#notice').textContent(),/PDF guardado en \/home\/alumno\//,
   await page.locator('#diagram-export-status').textContent());
 assert.equal(await page.evaluate(()=>globalThis.pdfSignature),'%PDF-');
});

test('Equipos y corrientes en Simple abre la biblioteca oculta y permite insertar un equipo',async t=>{
  const page=await browserPage(t);
  await openProject(page,example);
  const equipment=page.locator('.equipment-panel');
  await page.locator('#diagram-library').evaluate(button=>button.click());
  assert(await equipment.getAttribute('hidden')!==null);
  await page.locator('#workspace-view').click();
  await page.getByRole('button',{name:'Equipos y corrientes',exact:true}).click();
  const cooler=equipment.locator('[data-type="Cooler"]');
  await cooler.waitFor();
  const nodes=page.locator('#diagram .node');
  const count=await nodes.count();
  await cooler.click();
  assert.equal(await nodes.count(),count+1);
  await page.locator('#workspace-view').click();
  assert(await equipment.getAttribute('hidden')!==null);
});

test('Equipos y corrientes en Simple adapta las fichas al ancho de la biblioteca',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.setViewportSize({width:1280,height:800});
  await openProject(page,example);
  await page.getByRole('button',{name:'Equipos y corrientes',exact:true}).click();
  const palette=page.locator('#palette');
  // Mezclador y divisor comparten grupo (en Simple, «Corrientes» solo tiene la corriente de materia).
  const cards=palette.locator('.palette-item:is([data-type="Mixer"],[data-type="Splitter"])');
  const layout=()=>cards.evaluateAll(items=>items.map(item=>{
    const card=item.getBoundingClientRect();
    const label=item.querySelector('span').getBoundingClientRect();
    return {x:card.x,y:card.y,width:card.width,labelFits:label.right<=card.right && label.bottom<=card.bottom};
  }));
  let boxes=await layout();
  assert.equal(boxes[0].x,boxes[1].x,'La biblioteca angosta usa una columna');
  assert.ok(boxes[1].y>boxes[0].y && boxes.every(box=>box.labelFits));
  await page.locator('.sim-cad-workspace').evaluate(workspace=>workspace.style.setProperty('--sim-cad-left','310px'));
  boxes=await layout();
  assert.equal(boxes[0].y,boxes[1].y,'La biblioteca ancha usa varias columnas');
  assert.ok(boxes[1].x>boxes[0].x && boxes.every(box=>box.labelFits));
});

test('Vista Simple mantiene la corrida, el zoom y la etapa al pasar a Completa',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  const picker=page.locator('#workspace-view');
  assert.equal(await picker.getAttribute('aria-checked'),'false');
  await page.locator('#theme-toggle').click();
  assert.equal(await page.locator('#diagram').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(43, 36, 29)');
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).getPropertyValue('--spx-accent').trim()),'#D9691F');
  await page.locator('#theme-toggle').click();
  for (const width of [1280,1422]){
    await page.setViewportSize({width,height:800});
    for(const target of ['#calculate-button','#process-explorer-open','#project-title','#simple-compounds','#workspace-view','#tools-menu > summary','#help-menu > summary']){
      const control=await page.locator(target).boundingBox();
      assert(control.x>=0&&control.x+control.width<=width,target+' queda dentro de la pantalla');
    }
  }
  await page.setViewportSize({width:1280,height:800});
  await page.addStyleTag({content:'body[data-workspace-view="simple"] .app-header .app-menu > summary { font-size: 15px }'});
  const help=page.locator('#help-menu > summary');
  const helpBox=await help.boundingBox();
  assert(helpBox.x+helpBox.width<=1280);
  const brandBox=await page.locator('.sim-brand').boundingBox();
  assert(Math.abs(helpBox.y+helpBox.height/2-brandBox.y-brandBox.height/2)<4,'Ayuda comparte fila con el logo a 1280 px');
  await help.click({trial:true});
  await page.keyboard.press('Alt+Shift+KeyV');
  assert.equal(await picker.getAttribute('aria-checked'),'true');
  await page.keyboard.press('Alt+Shift+KeyV');
  assert.equal(await picker.getAttribute('aria-checked'),'false');
  await page.locator('#examples-menu > summary').click();
  const numeric=page.getByText('Por número',{exact:true});
  await numeric.click();
  const numbers=await numeric.locator('..').locator('button').allTextContents();
  assert.deepEqual(numbers.map(label=>Number(label.split(' · ')[0])),Array.from({length:29},(_,i)=>i+1));
  const felder=page.locator('#examples-quick-menu summary',{hasText:'Problemas de Felder'});
  await felder.click();
  assert.deepEqual((await felder.locator('..').locator('button').allTextContents()).map(label=>label.split(' · ')[0]),['Felder 4.4-1','Felder 4.4-2','Felder 4.5-1','Felder 4.5-2','Felder 4.7','Felder 6.5-2']);
  await page.locator('#examples-menu > summary').click();
  assert.equal(await page.locator('.app-header .command-bar').count(),1);
  assert.match(await page.locator('#simple-add').evaluate(el=>getComputedStyle(el).fontFamily),/BlinkMacSystemFont/);
  assert.equal(await page.locator('#examples-menu summary svg').count(),1);
  assert(await page.getByRole('button',{name:'Abrir un ejemplo',exact:true}).isVisible());
  const dockControls=page.locator('.sim-cad-controls,.sim-cad-index,#results-popout');
  assert.equal(await dockControls.filter({visible:true}).count(),0);
  assert(await page.locator('#tools-menu').isVisible(),'Herramientas también está en Simple');
  assert(!await page.locator('#settings-button').isVisible(),'Las utilidades avanzadas no aparecen en Simple');
  const admin=page.locator('#admin-nav-link');
  assert.equal(await admin.evaluate(link=>link.closest('footer')?.className),'site-footer');
  assert.equal(await page.locator('.app-header #admin-nav-link').count(),0);
  await openProject(page,example);
  await page.locator('#simple-add').click();
  assert(await page.locator('.equipment-panel').isVisible());
  await page.locator('#simple-add').click();
  assert(!await page.locator('.equipment-panel').isVisible());
  await page.locator('#calculate-button').click();
  await page.locator('#process-explorer-open').click();
  const explorer=page.locator('#process-explorer-panel');
  assert(await explorer.isVisible());
  assert.equal(await explorer.evaluate(el=>el.parentElement.dataset.edge),'right');
  const close=await explorer.locator('#process-explorer-close').boundingBox();
  const header=await explorer.locator('.explorer-top').boundingBox();
  assert.equal(close.width,24);
  assert.equal(close.height,24);
  assert(header.x+header.width-close.x-close.width>=8);

  const grip=page.locator('.sim-cad-slot[data-edge="right"] > .sim-cad-resizer');
  const initial=await explorer.boundingBox();
  const handle=await grip.boundingBox();
  assert(handle);
  const x=handle.x+handle.width/2,y=handle.y+handle.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x-65,y,{steps:5});
  await page.mouse.up();
  const expanded=(await explorer.boundingBox()).width;
  assert(expanded>initial.width+50);
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(edge=>document.querySelector('#process-explorer-panel').parentElement.dataset.edge===edge,'bottom');
  assert(!await grip.isVisible());
  await page.setViewportSize({width:1280,height:800});
  await page.waitForFunction(edge=>document.querySelector('#process-explorer-panel').parentElement.dataset.edge===edge,'right');
  assert.equal((await explorer.boundingBox()).width,expanded);
  const values=explorer.locator('.explorer-inline-summary');
  assert(await values.isVisible());
  await explorer.getByRole('button',{name:'Ocultar resultado',exact:true}).click();
  assert(!await values.isVisible());
  // Simple (0.78.0): solo Resumen, Materia y Energía, sin reproducción automática.
  for(const name of ['Variables','Ecuaciones','Todo'])assert(!await explorer.getByRole('button',{name,exact:true}).isVisible(),name+' queda en Avanzado');
  for(const id of ['#process-explorer-play','#process-explorer-stop','#process-explorer-speed','#process-explorer-progress'])assert(!await page.locator(id).isVisible(),id+' queda en Avanzado');
  await explorer.getByRole('button',{name:'Materia',exact:true}).click();
  assert.equal(await explorer.getAttribute('data-view'),'mass');
  await explorer.getByRole('button',{name:'Energía',exact:true}).click();
  assert.equal(await explorer.getAttribute('data-view'),'energy');
  await explorer.getByRole('button',{name:'Resumen',exact:true}).click();
  assert(await values.isVisible());
  await page.locator('#process-explorer-next').click();
  const stage=await page.locator('#process-explorer-counter').innerText();
  const diagram=await page.locator('#diagram').getAttribute('viewBox');
  await picker.click();
  assert.equal(await page.locator('main > .command-bar').count(),1);
  assert(await page.locator('#tools-menu').isVisible());
  assert(await page.locator('.equipment-panel .sim-cad-controls').isVisible());
  await picker.click();
  assert.equal(await page.locator('#process-explorer-counter').innerText(),stage);
  assert.equal(await page.locator('#diagram').getAttribute('viewBox'),diagram);
  assert.equal(await page.evaluate(()=>resultValidity),'valid');
  await page.locator('#help-menu summary').click();
  await page.locator('#about-button').click();
  assert.equal(await page.locator('#about-dialog [data-online-version]').innerText(),'SimProX Online · '+onlineVersion);
});

test('Gráficas sanea la posición guardada y deja accesibles menú y cabecera',async t=>{
  const page=await browserPage(t,result,async page=>{
    await page.addInitScript(()=>localStorage.setItem('sim-dock-layout-cad-v3',JSON.stringify({
      chartsFloatingV1:true,charts:{mode:'float',box:{x:250,y:8,w:680,h:850}}
    })));
  });
  const panel=page.locator('#charts-dialog');
  const check=()=>page.waitForFunction(()=>{
    const rect=document.querySelector('#charts-dialog').getBoundingClientRect();
    const bottom=Math.max(...[...document.querySelectorAll('.app-header,.command-bar')].map(el=>el.getBoundingClientRect().bottom));
    return rect.top>=bottom+7&&rect.bottom<=innerHeight-7;
  });
  await page.locator('#charts-open').click();
  await check();
  const title=await panel.locator('.panel-heading h2').boundingBox();
  await page.mouse.move(title.x+15,title.y+title.height/2);
  await page.mouse.down();
  await page.mouse.move(title.x+15,2,{steps:5});
  await page.mouse.up();
  await check();
  await page.locator('#workspace-view').click();
  await check();
  await page.setViewportSize({width:390,height:760});
  await check();
  await page.locator('#charts-close').click();
  assert(!await panel.isVisible());
});

test('Gráficas se abre sobre el editor Simple en celular y tableta',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  for(const [width,height] of [[390,844],[820,1180]]){
    await page.setViewportSize({width,height});
    await openChartsFromTools(page);
    const panel=page.locator('#charts-dialog');
    assert.equal(await panel.getAttribute('data-sim-cad-mode'),'float');
    const box=await panel.boundingBox();
    assert.ok(box.x>=0&&box.y>=0&&box.width+box.x<=width&&box.height+box.y<=height);
    await page.locator('#charts-close').click();
    assert(!await panel.isVisible());
  }
});

test('Simple: Herramientas abre Balances después de calcular y la barra arma un proyecto nuevo',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await openProject(page,example);
  await page.locator('#tools-menu > summary').click();
  assert(await page.locator('#tools-balances').isDisabled(),'Sin resultados vigentes Balances espera el cálculo');
  await page.locator('#tools-menu > summary').click();
  await page.locator('#calculate-button').click();
  await page.waitForFunction(()=>document.querySelector('#calculation-state').textContent==='Resultados vigentes');
  await page.locator('#tools-menu > summary').click();
  await page.locator('#tools-balances').click();
  assert(await page.locator('#results-panel').isVisible());
  assert.equal(await page.locator('#tools-menu').getAttribute('open'),null,'el menú se cierra al elegir');
  await page.locator('#simple-compounds').click();
  const dialog=page.locator('#compounds-dialog');
  assert(await dialog.isVisible());
  assert.equal(await dialog.locator('#compounds-model-select').inputValue(),await page.locator('#model-select').inputValue());
  await dialog.getByRole('button',{name:'Listo',exact:true}).click();
  assert.equal(await page.locator('#simple-new').count(),0,'Nuevo proyecto queda en Archivo');
  assert(await page.locator('#project-title').isVisible(),'el nombre del proyecto se ve en la barra de Simple');
  assert.equal(await page.locator('#diagram #canvas-grid-pattern').count(),0);
  assert(await page.locator('#canvas-wrap #tools-grid').isVisible(),'la cuadrícula se activa con un interruptor dentro del diagrama');
  await page.locator('#tools-grid').click();
  assert.equal(await page.locator('#tools-grid').getAttribute('aria-checked'),'true');
  assert.equal(await page.locator('#diagram #canvas-grid-pattern').count(),1);
});

test('La ventana de Gráficas se mueve y redimensiona en Vista Simple',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await openProject(page,example);
  await page.locator('#calculate-button').click();
  for(const width of [390,1180,1280]){
    await page.setViewportSize({width,height:800});
    await page.locator('#tools-menu > summary').click({trial:true});
  }
  await openChartsFromTools(page);
  await page.locator('#charts-content').waitFor();
  assert(await page.getByRole('button',{name:'Descargar PNG'}).isVisible());
  assert(!await page.locator('#charts-format').isVisible());
  assert(!await page.locator('#charts-dataset').isVisible());
  await page.getByRole('button',{name:'Editar gráfica'}).click();
  assert(await page.locator('#charts-x').isVisible());
  assert(await page.locator('#charts-y2').isVisible());
  assert(await page.locator('#charts-title').isVisible());
  await page.getByRole('button',{name:'Editar gráfica'}).click();
  const panel=page.locator('#charts-dialog');
  async function drag(handle,dx,dy){
    const box=await handle.boundingBox();
    assert(box);
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:5});
    await page.mouse.up();
  }
  const initial=await panel.boundingBox();
  await drag(panel.locator('.panel-heading h2'),-50,30);
  const moved=await panel.boundingBox();
  assert(moved.x<initial.x&&moved.y>initial.y);
  await drag(panel.locator('.sim-cad-size-grip'),50,30);
  const resized=await panel.boundingBox();
  assert(resized.width>moved.width&&resized.height>moved.height);
});

test('Desktop Simple reserva espacio para los menús debajo del título de ventana',async t=>{
  const page=await browserPage(t,result,async page=>{
    await page.route('**/desktop-mode.js',route=>route.fulfill({contentType:'text/javascript',body:"globalThis.SimDesktop=true;globalThis.SimDesktopEngine='debian';"}));
  },'simple');
  assert.equal(await page.locator('.sim-brand sup:visible').innerText(),'Desktop');
  await page.evaluate(()=>{
    document.documentElement.classList.add('sim-desktop','desktop-custom-frame');
    const title=document.createElement('div');
    title.className='desktop-titlebar';
    title.innerHTML='<div class="desktop-window-controls"><button aria-label="Minimizar">−</button></div>';
    document.querySelector('.app-header').before(title);
  });
  const minimize=page.getByRole('button',{name:'Minimizar'});
  for(const view of ['simple','complete']){
    if(await page.locator('body').getAttribute('data-workspace-view')!==view)await page.locator('#workspace-view').click();
    assert.equal(await minimize.evaluate(button=>getComputedStyle(button).color),'rgb(42, 33, 26)');
  }
  await page.locator('#workspace-view').click();
  for(const width of [1280,900]){
    await page.setViewportSize({width,height:800});
    const title=await page.locator('.desktop-titlebar').boundingBox();
    const header=await page.locator('.app-header').boundingBox();
    assert(title&&header&&header.y>=title.y+title.height);
    for(const id of ['file-menu > summary','calculate-button','workspace-view']){
      const control=await page.locator('#'+id).boundingBox();
      assert(control&&control.y>=header.y&&control.y+control.height<=header.y+header.height);
    }
    await page.locator('#examples-menu > summary').click();
    assert(await page.getByText('Por número',{exact:true}).isVisible());
    await page.locator('#examples-menu > summary').click();
  }
});

test('El tirador de los diálogos compartidos no tapa contenido ni acciones',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  const dialogs=page.locator('dialog.sim-dialog-resizable');
  assert.ok(await dialogs.count()>0);
  for(const viewport of [{width:1280,height:800},{width:390,height:680}]){
    await page.setViewportSize(viewport);
    for(const dialog of await dialogs.all()){
      await dialog.evaluate(node=>node.showModal());
      const grip=dialog.getByRole('button',{name:'Redimensionar ventana'});
      for(const key of [null,'ArrowDown']){
        if(key)await grip.press(key);
        const {id,overlaps}=await grip.evaluate(handle=>{
          const dialog=handle.closest('dialog');
          const grip=handle.getBoundingClientRect();
          const overlaps=[...dialog.children].some(child=>{
            if(child===handle)return false;
            const rect=child.getBoundingClientRect();
            return rect.width>0 && rect.height>0 && rect.bottom>grip.top+1 &&
              rect.top<grip.bottom && rect.right>grip.left && rect.left<grip.right;
          });
          return {id:dialog.id,overlaps};
        });
        assert.equal(overlaps,false,id+' a '+viewport.width+' px');
      }
      await dialog.evaluate(node=>node.close());
    }
  }
});

test('Online y Desktop: diálogos compactos, acciones principales y tirador en la esquina',async t=>{
  const headers=[];
  for(const desktop of [false,true]){
    const page=await browserPage(t,result,desktop?async page=>{
      await page.route('**/desktop-mode.js',route=>route.fulfill({
        contentType:'text/javascript',body:"globalThis.SimDesktop=true;globalThis.SimDesktopEngine='windows';"
      }));
    }:undefined,'simple');
    await page.setViewportSize({width:1280,height:800});
    for(const id of ['local-project-dialog','settings-dialog','about-dialog','information-dialog']){
      const dialog=page.locator('#'+id);
      await dialog.evaluate(node=>node.showModal());
      assert.equal(await dialog.locator('.sim-dialog-size').count(),0);
      await dialog.locator('.dialog-heading .dialog-close').click();
    }
    const headerStyle=async header=>header.evaluate(node=>{
      const close=node.querySelector('.dialog-close,#charts-close');
      const frame=node.getBoundingClientRect();
      const button=close.getBoundingClientRect();
      return {
        background:getComputedStyle(node).backgroundColor,
        height:frame.height,
        closeWidth:button.width,
        closeHeight:button.height,
        insetRight:frame.right-button.right,
        insetBottom:frame.bottom-button.bottom,
      };
    });
    const closeStyle=async button=>{
      const read=()=>button.evaluate(node=>{
        const style=getComputedStyle(node);
        return [style.backgroundColor,style.color,style.borderTopColor,style.borderTopLeftRadius];
      });
      await page.mouse.move(0,0);
      await button.evaluate(node=>{node.blur();node.style.transition='none';});
      const normal=await read();
      await button.hover();
      return {normal,hover:await read()};
    };
    const settings=page.locator('#settings-dialog');
    await settings.evaluate(dialog=>dialog.showModal());
    const standard=await closeStyle(settings.locator('.dialog-close'));
    const modalHeader=await headerStyle(settings.locator('.dialog-heading'));
    assert.notEqual(standard.normal[0],standard.hover[0]);
    await settings.locator('.dialog-close').click();
    await openProject(page,example);
    await page.locator('#calculate-button').click();
    await page.locator('#process-explorer-open').click();
    const explorerClose=page.locator('#process-explorer-close');
    assert.deepEqual(await closeStyle(explorerClose),standard);
    await explorerClose.click();
    const colors=await page.locator('#local-project-dialog').evaluate(dialog=>{
      dialog.showModal();
      const colors=[...dialog.querySelectorAll('.local-project-controls button')]
        .map(button=>getComputedStyle(button).backgroundColor);
      dialog.close();
      return colors;
    });
    assert.notEqual(colors[0],colors[1]);
    const information=page.locator('#information-dialog');
    await information.evaluate(dialog=>{
      dialog.querySelector('pre').textContent=Array(90).fill('Contenido de la licencia').join('\n');
      dialog.showModal();
    });
    assert(await information.locator('.dialog-body').evaluate(body=>body.scrollHeight>body.clientHeight));
    await information.getByRole('button',{name:'Volver',exact:true}).click();
    assert(!await information.isVisible());
    const diagnosis=page.locator('#diagnostics-dialog');
    await diagnosis.evaluate(dialog=>dialog.showModal());
    const grip=diagnosis.getByRole('button',{name:'Redimensionar ventana'});
    for(const key of [null,'ArrowRight','ArrowDown']){
      if(key)await grip.press(key);
      const box=await diagnosis.boundingBox();
      const handle=await grip.boundingBox();
      assert(Math.abs(box.x+box.width-handle.x-handle.width)<=2);
      assert(Math.abs(box.y+box.height-handle.y-handle.height)<=2);
    }
    await diagnosis.getByRole('button',{name:'Listo',exact:true}).click();
    await openChartsFromTools(page);
    const charts=page.locator('#charts-dialog');
    const panel=await charts.boundingBox();
    const title=await charts.locator('.panel-heading').boundingBox();
    assert(Math.abs(panel.x-title.x)<=2);
    assert(Math.abs(panel.width-title.width)<=2);
    const chartGrip=charts.locator('.sim-cad-size-grip');
    assert(await chartGrip.isVisible());
    const chartBody=await charts.locator('.charts-body').boundingBox();
    const chartHandle=await chartGrip.boundingBox();
    assert(chartBody.y+chartBody.height<=chartHandle.y,'El tirador queda debajo del área de scroll');
    assert.deepEqual(await closeStyle(charts.locator('#charts-close')),standard);
    const chartHeader=await headerStyle(charts.locator('.panel-heading'));
    for(const header of [modalHeader,chartHeader]){
      assert.equal(header.closeWidth,32);
      assert.equal(header.closeHeight,32);
      assert.ok(header.insetRight>=4 && header.insetBottom>=2);
    }
    headers.push({modalHeader,chartHeader});
    await charts.locator('#charts-close').click();
  }
  assert.deepEqual(headers[1],headers[0]);
});

test('La composición se puede mostrar en las etiquetas de corriente',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 assert.equal(await page.locator('.node-composition').count(),0);
 await page.locator('#tools-menu summary').click();await page.locator('#settings-button').click();
 await page.locator('#settings-composition').check();
 await page.locator('#settings-dialog [data-close-dialog]').first().click();
 const before=await page.locator('.node-composition').allTextContents();
 assert.ok(before.length>0&&before.every(text=>/^[wx]: .+ \d[.,]\d/.test(text)),before.join('|'));
 await page.locator('#calculate-button').click();
 await page.waitForFunction(()=>document.querySelector('#result-validity')?.dataset.state==='valid');
 const after=await page.locator('.node-composition').allTextContents();
 assert.ok(after.length>=before.length&&after.every(text=>/^[wx]: /.test(text)));
 // La composición va sobre la línea de lectura, nunca encima de la guía de la flecha.
 assert.equal(await page.locator('.diagram-callout:has(.node-composition) .node-composition').first().getAttribute('y'),'-13');
});

test('El interruptor Simple / Avanzado muestra ambas opciones y marca la activa',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 const mode=page.locator('#workspace-view');
 assert.equal(await mode.getAttribute('role'),'switch');
 assert.deepEqual(await mode.locator('.mode-option').allTextContents(),['Simple','Avanzado']);
 const bodyView=()=>page.locator('body').getAttribute('data-workspace-view');
 const active=()=>page.evaluate(()=>[...document.querySelectorAll('#workspace-view .mode-option')].filter(o=>getComputedStyle(o).backgroundColor!=='rgba(0, 0, 0, 0)').map(o=>o.textContent));
 await page.waitForTimeout(300);
 const first=await bodyView();
 assert.deepEqual(await active(),[first==='simple'?'Simple':'Avanzado']);
 await mode.click();
 assert.equal(await mode.getAttribute('aria-checked'),String(first==='simple'));
 await page.waitForTimeout(300); // la transición de color dura 150 ms
 assert.deepEqual(await active(),[first==='simple'?'Avanzado':'Simple']);
});

test('Inspector: los modos avanzados solo se ven en Avanzado y conservan el cálculo',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.evaluate(()=>{graph.nodes.push({id:'hx',type:'Heater',name:'Calentador prueba',x:300,y:300,outlet_C:70,calc_mode:'duty',duty_kW:100});selection={node:'hx'};renderInspector();});
  assert.equal(await page.locator('#inspector .advanced-section').count(),0,'En modo simple no hay secciones avanzadas');
  assert.match(await page.locator('#inspector').innerText(),/opciones avanzadas/);
  await page.locator('#workspace-view').click();
  assert.equal(await page.locator('#inspector .advanced-section').count(),1);
  assert.equal(await page.locator('#inspector [data-field="duty_kW"]').inputValue(),'100');
  await page.locator('#inspector select[data-field="calc_mode"]').selectOption('vapor_fraction');
  assert.equal(await page.locator('#inspector [data-field="outlet_vf"]').count(),1);
  assert.equal(await page.evaluate(()=>nodeById('hx').calc_mode),'vapor_fraction');
  await page.locator('#inspector select[data-field="calc_mode"]').selectOption('temperature');
  assert.equal(await page.locator('#inspector [data-field="outlet_C"]').count(),1);
});

test('Modo Simple: Ayuda cierra los menús después de Herramientas, Acerca de lista 5 novedades y hay enlace a Tecito',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  assert.equal(await page.locator('.app-menus #help-menu').count(),1,'Ayuda queda en el menú principal en Simple');
  const order=await page.locator('.app-menus > .app-menu').evaluateAll(menus=>menus.filter(menu=>getComputedStyle(menu).display!=='none').map(menu=>menu.id));
  assert.deepEqual(order,['file-menu','examples-menu','tools-menu','help-menu']);
  await page.locator('#tools-menu > summary').click();
  const tools=await page.locator('#tools-menu .menu-panel :is(button)').evaluateAll(items=>items.filter(item=>item.offsetParent).map(item=>item.textContent.trim()));
  assert.deepEqual(tools,['Gráficas','Balances y corrientes'],'Diagnóstico queda en Avanzado (o en «Ver detalle» de un aviso)');
  await page.keyboard.press('Escape');
  await page.locator('#workspace-view').click();
  assert.equal(await page.locator('.app-menus #help-menu').count(),1,'En Avanzado Ayuda sigue en el menú principal');
  await page.locator('#help-menu summary').click();
  const tea=page.locator('#help-menu a[href="https://tecito.app/simprox"]');
  assert.match(await tea.innerText(),/Ayudar a SimProX con un tecito/);
  assert.equal(await tea.locator('.tecito-icon').count(),1);
  assert.equal(await page.locator('#about-dialog h3:has-text("Últimas novedades") + ul > li').count(),5);
  assert.equal(await page.locator('#help-menu a[href="/historia.html"], #about-dialog a[href="/historia.html"]').count(),0);
});

test('Inspector avanzado de máquinas e intercambiador: modos, campos y vuelta a Simple',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.evaluate(()=>{
    graph.nodes.push({id:'cp',type:'Compressor',name:'Compresor prueba',x:300,y:300,outlet_pressure_kPa:300,efficiency_pct:75,calc_mode:'pressure_ratio',pressure_ratio:3},
      {id:'hx2',type:'HeatExchanger',name:'Intercambiador prueba',x:400,y:300,heat_duty_kW:40,calc_mode:'ua',area_m2:2,u_W_m2K:500});
    selection={node:'cp'};renderInspector();
  });
  assert.equal(await page.locator('#inspector .advanced-section').count(),0);
  assert.match(await page.locator('#inspector').innerText(),/opciones avanzadas/);
  await page.locator('#workspace-view').click();
  assert.equal(await page.locator('#inspector [data-field="pressure_ratio"]').inputValue(),'3');
  assert.equal(await page.locator('#inspector [data-field="outlet_pressure_kPa"]').count(),0,'El campo simple se oculta mientras otro modo está activo');
  await page.locator('#inspector select[data-field="process_path"]').selectOption('polytropic');
  assert.equal(await page.evaluate(()=>nodeById('cp').process_path),'polytropic');
  await page.evaluate(()=>{selection={node:'hx2'};renderInspector();});
  assert.equal(await page.locator('#inspector [data-field="u_W_m2K"]').inputValue(),'500');
  await page.locator('#inspector select[data-field="calc_mode"]').selectOption('hot_out');
  assert.equal(await page.locator('#inspector [data-field="hot_out_C"]').count(),1);
  await page.locator('#inspector select[data-field="calc_mode"]').selectOption('duty');
  assert.equal(await page.locator('#inspector [data-field="heat_duty_kW"]').inputValue(),'40');
});

test('Inspector avanzado de reactores: modo térmico y caída de presión',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.evaluate(()=>{
    graph.nodes.push({id:'rx',type:'ConversionReactor',name:'Reactor prueba',x:300,y:300,outlet_C:500,conversion:50,phase:'Vapor',base_compound:graph.compounds[0],stoichiometry:Object.fromEntries(graph.compounds.map(c=>[c,0])),thermal_mode:'isothermal'});
    selection={node:'rx'};renderInspector();
  });
  assert.equal(await page.locator('#inspector .advanced-section').count(),0);
  assert.match(await page.locator('#inspector').innerText(),/opciones avanzadas/);
  await page.locator('#workspace-view').click();
  assert.equal(await page.locator('#inspector select[data-field="thermal_mode"]').inputValue(),'isothermal');
  assert.equal(await page.locator('#inspector option[value="adiabatic"]').count(),1);
  await page.locator('#inspector select[data-field="reactor-type"]').selectOption('EquilibriumReactor');
  assert.equal(await page.locator('#inspector option[value="adiabatic"]').count(),0,'El equilibrio no ofrece adiabático');
  await page.locator('#inspector select[data-field="thermal_mode"]').selectOption('temperature');
  assert.equal(await page.locator('#inspector [data-field="outlet_C"]').count(),1);
});

test('El bloque Ajuste solo se ofrece en la vista Avanzada',async t=>{
 const page=await browserPage(t);
 await openProject(page,example);
 await page.keyboard.press('Alt+Shift+KeyV');
 assert.equal(await page.evaluate(()=>document.body.dataset.workspaceView),'simple');
 assert.equal(await page.locator('#palette [data-type="Adjust"]').count(),0);
 await page.keyboard.press('Alt+Shift+KeyV');
 assert.equal(await page.evaluate(()=>document.body.dataset.workspaceView),'complete');
 assert.equal(await page.locator('#palette [data-type="Adjust"]').count(),1);
 assert.equal(await page.locator('#palette [data-type="Spec"]').count(),1);
});

test('Simple 0.78.0: ejemplos de Avanzado ocultos y aviso con «Pasar a Avanzado» al calcular uno',async t=>{
  const page=await browserPage(t,result,undefined,'simple');
  await page.locator('#examples-menu > summary').click();
  const shown=await page.locator('#examples-quick-menu details').first().locator('button').evaluateAll(items=>items.map(item=>getComputedStyle(item).display!=='none'?item.textContent.slice(0,2):null).filter(Boolean));
  assert.deepEqual(shown,['01','02','03','04','05','06','09','11','12','14','15','17','18','19','21','28','29']);
  await page.locator('#examples-menu > summary').click();
  await page.evaluate(()=>document.querySelector('#examples-dialog [data-example="HeatExchangerWater"]').click());
  await page.locator('#calculate-button:not([disabled])').waitFor();
  await page.locator('#calculate-button').click();
  await page.locator('#notice .notice-advanced').waitFor();
  assert.match(await page.locator('#notice').textContent(),/usa funciones del modo Avanzado \(Intercambiador\)/);
  await page.locator('#notice .notice-advanced').click();
  assert.equal(await page.evaluate(()=>document.body.dataset.workspaceView),'complete');
  await page.locator('#examples-menu > summary').click();
  assert.equal(await page.locator('#examples-quick-menu details').first().locator('button').evaluateAll(items=>items.filter(item=>getComputedStyle(item).display!=='none').length),29,'en Avanzado vuelven todos los ejemplos');
});

test('Separador de componentes: ficha con un porcentaje por compuesto y ejemplo 30 cargado',async t=>{
  const page=await browserPage(t);
  await reloadCompleteEditor(page);
  await openProject(page,await load('../../site/examples/Felder4_7.json'));
  assert.equal(await page.locator('#diagram .equipment-node').count(),2);
  await page.locator('#diagram [data-node="ext"] .equipment-hit').click({force:true});
  const fields=page.locator('#inspector [data-field^="to_outlet1:"]');
  assert.deepEqual(await fields.evaluateAll(inputs=>inputs.map(i=>[i.dataset.field,i.value])),[['to_outlet1:Water','0'],['to_outlet1:Acetic acid','96.1328'],['to_outlet1:1-hexanol','100']]);
  await fields.nth(1).fill('90');
  await page.locator('#diagram [data-node="mix"] .equipment-hit').click({force:true});
  await page.locator('#diagram [data-node="ext"] .equipment-hit').click({force:true});
  assert.equal(await page.locator('#inspector [data-field="to_outlet1:Acetic acid"]').inputValue(),'90');
  assert.deepEqual(await page.locator('#diagram [data-node="ext"] .port').count(),3);
});
