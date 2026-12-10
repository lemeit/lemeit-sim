// Graba la guía en video de SimProX Online que muestra la portada.
// La interfaz es la real (site/). Los resultados son respuestas del motor DWSIM
// guardadas con tools/demo/capturar-motor.mjs (tools/demo/respuestas-motor/) o,
// para el ejemplo 06, el resultado real de tests/fixtures/example6-results.json.
// Uso: node tools/demo/grabar-guia.mjs [capitulo...]   → media/guia/v2/*.webm, *.mp4, *.jpg
// Los videos no viajan dentro del Worker: el flujo «Publicar guía en video» los sube a
// packages.lemeit.ar/guia/v2/. Al regrabar con cambios, usar una carpeta nueva (v2…).
import {once} from 'node:events';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';

const root=new URL('../../',import.meta.url);
const load=path=>readFile(new URL(path,root));
const salida=new URL('media/guia/v2/',root),temporal=new URL('.build/guia/',root);
const W=1280,H=720;
let catalog=await load('site/catalog-cache.json'),estadoMotor=null;
try{const real=JSON.parse(await load('tools/demo/respuestas-motor/catalogo-y-estado.json'));catalog=JSON.stringify(real['GET /api/catalog'].body);estadoMotor=real['GET /api/status'].body;}catch{}
const respuestas={};
async function respuesta(ejemplo){
  if(respuestas[ejemplo]!==undefined)return respuestas[ejemplo];
  try{respuestas[ejemplo]=JSON.parse(await load(`tools/demo/respuestas-motor/${ejemplo}.json`));}
  catch{respuestas[ejemplo]=ejemplo==='MulticomponentBalance'?{'POST /api/simulate':{status:200,body:JSON.parse(await load('tests/fixtures/example6-results.json'))}}:null;}
  return respuestas[ejemplo];
}
const types={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml',json:'application/json',ttf:'font/ttf',png:'image/png',webm:'video/webm',mp4:'video/mp4',jpg:'image/jpeg',ico:'image/x-icon',webmanifest:'application/manifest+json'};
const estado={sesion:true,ejemplo:'MulticomponentBalance',proyectos:[]};
const ahora=()=>Math.floor(Date.now()/1000);
const json=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data));};
const server=createServer(async (req,res)=>{
  const url=new URL(req.url,'http://localhost');let path=url.pathname;
  const cuerpo=async()=>{let s='';for await(const c of req)s+=c;return s?JSON.parse(s):null;};
  try{
    if(path==='/api/auth/me')return json(res,estado.sesion?{authenticated:true,role:'student',student_name:'Estudiante',class_name:'Operaciones Unitarias · demostración',expires_at:ahora()+5400,server_time:ahora(),class_expires_at:ahora()+5400}:{authenticated:false});
    if(path==='/api/auth/login'){await cuerpo();estado.sesion=true;return json(res,{role:'student'});}
    if(path==='/api/auth/logout'){estado.sesion=false;return json(res,{});}
    if(path==='/api/status')return json(res,estadoMotor?{...estadoMotor,started_at:new Date(Date.now()-3600e3).toISOString(),uptime_s:3600}:{gateway_version:'0.35.0',state:'ready',supported_equipment:['MaterialStream','EnergyStream','Mixer','Splitter','Heater','Cooler','Separator','Pump','Compressor','Expander','Tank','Valve','HeatExchanger','ConversionReactor','EquilibriumReactor'],supported_features:['simple_material_recycle'],started_at:new Date().toISOString(),uptime_s:3600});
    if(path==='/api/catalog')return json(res,catalog);
    if(path==='/api/projects'){
      if(req.method==='POST'){const {graph}=await cuerpo();const id='10000000-0000-4000-8000-00000000000'+estado.proyectos.length;estado.proyectos.push({id,title:graph.title,graph,revision:1,updated_at:ahora()});return json(res,{id,revision:1},201);}
      return json(res,{projects:estado.proyectos});
    }
    if(path.startsWith('/api/projects/')){const p=estado.proyectos.find(p=>path.endsWith(p.id));if(req.method==='PUT'){const {graph}=await cuerpo();p.graph=graph;p.revision++;return json(res,{id:p.id,revision:p.revision});}return json(res,{project:p});}
    if(['/api/simulate','/api/dynamics/tank','/api/dynamics/capabilities'].includes(path)){
      const enviado=req.method==='POST'?await cuerpo():null;
      const r=await respuesta(estado.ejemplo),clave=`${req.method} ${path}`;
      if(enviado&&!r?.[clave]){await mkdir(new URL('tools/demo/solicitudes/',root),{recursive:true});await writeFile(new URL(`tools/demo/solicitudes/${estado.ejemplo}.json`,root),JSON.stringify({path,body:enviado},null,1));}
      if(path==='/api/dynamics/capabilities'&&!r?.[clave])return json(res,{supported:true});
      if(!r?.[clave])return json(res,{error:'Sin respuesta real del motor guardada para '+estado.ejemplo},503);
      if(req.method==='POST')await new Promise(r=>setTimeout(r,1400));
      return json(res,r[clave].body,r[clave].status);
    }
    if(path.startsWith('/api/'))return json(res,{error:'Operación no disponible.'},404);
    if(path.startsWith('/guia-local/')){const f=path.slice(12);if(!/^[\w.-]+$/.test(f))return res.writeHead(404).end();const datos=await readFile(new URL(f,salida));res.writeHead(200,{'Content-Type':types[f.split('.').at(-1)]});return res.end(datos);}
    if(path==='/'){path='/portada.html';}
    if(path==='/online'){if(!estado.sesion){res.writeHead(302,{Location:'/acceso.html?next=%2Fonline'});return res.end();}path='/index.html';}
    if(!/^\/[\w./-]+$/.test(path)||path.includes('..'))return res.writeHead(404).end();
    let body=await load('site'+path);
    if(path==='/portada.html')body=body.toString().replaceAll('https://packages.lemeit.ar/guia/v2/','/guia-local/');
    res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]??'application/octet-stream'});res.end(body);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base=`http://127.0.0.1:${server.address().port}`;

// Cursor y subtítulos visibles en el video (Playwright no graba el puntero del sistema).
const decorado=`(()=>{if(location.pathname==='/')HTMLMediaElement.prototype.play=function(){return Promise.resolve();};const add=()=>{if(document.getElementById('guia-cursor'))return;const st=document.createElement('style');st.textContent='#guia-cursor{position:fixed;z-index:2147483647;left:0;top:0;width:26px;height:26px;pointer-events:none;transition:transform .6s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 1px 2px #0006)}#guia-cursor.down svg{transform:scale(.82)}#guia-cursor::after{content:"";position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;background:#e0700066;opacity:0;transform:scale(.3)}#guia-cursor.down::after{opacity:1;transform:scale(1);transition:all .15s}#guia-caption{position:fixed;z-index:2147483646;left:50%;bottom:44px;transform:translateX(-50%);max-width:80%;padding:.55em 1.1em;background:#102322e8;color:#fff;font:600 20px/1.35 system-ui,sans-serif;border-left:4px solid #e07000;pointer-events:none;opacity:0;transition:opacity .35s}#guia-caption.on{opacity:1}#guia-caption small{display:block;font-weight:500;font-size:15px;color:#cfe3dd}';document.head.append(st);const c=document.createElement('div');c.id='guia-cursor';c.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l6.5 19 2.6-7.6L21 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';const p=JSON.parse(sessionStorage.getItem('guia-cursor')||'[640,360]');c.style.transition='none';c.style.transform='translate('+p[0]+'px,'+p[1]+'px)';document.body.append(c);requestAnimationFrame(()=>c.style.transition='');const cap=document.createElement('div');cap.id='guia-caption';document.body.append(cap);};if(document.body)add();else document.addEventListener('DOMContentLoaded',add);})();`;

async function escena(nombre,ejecutar){
  const browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{});
  const context=await browser.newContext({viewport:{width:W,height:H},deviceScaleFactor:1,locale:'es-AR',recordVideo:{dir:new URL(nombre+'/',temporal).pathname,size:{width:W,height:H}}});
  await context.addInitScript(decorado);
  // Identificadores estables: el proceso armado en pantalla coincide con la solicitud calculada por el motor real.
  await context.addInitScript(()=>{let n=0;crypto.randomUUID=()=>'a'+(++n).toString(16).padStart(7,'0')+'-0000-4000-8000-000000000000';});
  const page=await context.newPage();
  const errores=[];page.on('pageerror',e=>errores.push(e.message));if(process.env.DEPURAR)page.on('response',r=>{if(r.url().includes('/api/'))console.log(r.status(),r.request().method(),r.url(),r.request().headers()['x-sim-engine']||'');});
  const t0=Date.now();let inicio=0;
  const wait=ms=>page.waitForTimeout(ms);
  const pos=async(x,y)=>{await page.evaluate(([x,y])=>{const c=document.getElementById('guia-cursor');if(c)c.style.transform=`translate(${x}px,${y}px)`;sessionStorage.setItem('guia-cursor',JSON.stringify([x,y]));},[x,y]);};
  const api={page,wait,
    empezar:async()=>{await wait(300);inicio=(Date.now()-t0)/1000;},
    async mover(loc,dx=.5,dy=.5){await loc.waitFor();await loc.scrollIntoViewIfNeeded();const b=await loc.boundingBox();await pos(b.x+b.width*dx,b.y+b.height*dy);await wait(700);},
    async clic(loc,{dx=.5,dy=.5,pausa=500}={}){await api.mover(loc,dx,dy);await page.evaluate(()=>document.getElementById('guia-cursor')?.classList.add('down'));await wait(160);await loc.click({position:await loc.boundingBox().then(b=>({x:b.width*dx,y:b.height*dy}))});await page.evaluate(()=>document.getElementById('guia-cursor')?.classList.remove('down')).catch(()=>{});await wait(pausa);},
    async escribir(loc,texto){await api.clic(loc,{pausa:150});await loc.pressSequentially(texto,{delay:70});await wait(300);},
    async rotulo(titulo,detalle=''){await page.evaluate(([t,d])=>{const c=document.getElementById('guia-caption');if(!c)return;c.innerHTML='';c.append(t);if(d){const s=document.createElement('small');s.textContent=d;c.append(s);}c.classList.add('on');},[titulo,detalle]);await wait(400);},
    async sinRotulo(){await page.evaluate(()=>document.getElementById('guia-caption')?.classList.remove('on'));await wait(350);},
    async abrirEjemplo(id){
      estado.ejemplo=id;
      await api.clic(page.locator('#examples-menu > summary'));
      await api.clic(page.locator('#examples-browser-button'),{pausa:900});
      await api.clic(page.locator(`#examples-dialog [data-example-title="${id}"]`),{pausa:400});
      if(await page.locator('#replace-example-dialog').isVisible())await api.clic(page.locator('#confirm-example'));
      await page.locator('#diagram .node').first().waitFor();await wait(1200);
    },
    async calcular(){await api.clic(page.locator('#calculate-button'),{pausa:200});await page.waitForFunction(()=>['valid','failed'].includes(document.querySelector('#calculate-button')?.dataset.state),null,{timeout:20000});await wait(900);},
    async editorCompleto(){await page.goto(base+'/online',{waitUntil:'networkidle'});await page.locator('#workspace-view').click();await wait(600);},
  };
  try{await ejecutar(api);}finally{
    await wait(600);
    const video=page.video();await context.close();await browser.close();
    if(errores.length)console.warn(nombre,'errores de página:',errores);
    const crudo=await video.path(),fin=(Date.now()-t0)/1000;
    await convertir(crudo,nombre,inicio,fin);
  }
}

async function convertir(crudo,nombre,desde,fin){
  await mkdir(salida,{recursive:true});
  const out=n=>new URL(n,salida).pathname;
  const corte=['-ss',desde.toFixed(2),'-i',crudo,'-an','-vf','fps=25,scale=1280:720:flags=lanczos'];
  execFileSync('ffmpeg',['-y','-loglevel','error',...corte,'-c:v','libvpx-vp9','-b:v','0','-crf','40','-row-mt','1','-deadline','good','-cpu-used','2',out(nombre+'.webm')]);
  execFileSync('ffmpeg',['-y','-loglevel','error',...corte,'-c:v','libx264','-preset','slow','-crf','30','-pix_fmt','yuv420p','-movflags','+faststart','-profile:v','high',out(nombre+'.mp4')]);
  execFileSync('ffmpeg',['-y','-loglevel','error','-ss',String(Math.max(0,fin-desde-1.6)),'-i',out(nombre+'.mp4'),'-frames:v','1','-vf','scale=960:-2','-q:v','5',out(nombre+'.jpg')]);
  const kb=async f=>Math.round((await stat(out(f))).size/1024);
  console.log(`${nombre}: ${(fin-desde).toFixed(1)} s · webm ${await kb(nombre+'.webm')} KB · mp4 ${await kb(nombre+'.mp4')} KB`);
}

const capitulos={
  async '1-ingreso'(g){
    estado.sesion=false;
    await g.page.goto(base+'/',{waitUntil:'networkidle'});await g.empezar();
    await g.rotulo('Portada de SimProX','sim.lemeit.ar');await g.wait(1500);
    await g.clic(g.page.locator('.edition .action[href="/online"]'),{pausa:1200});
    await g.rotulo('Ingresá con el acceso que te da tu docente','Usuario y contraseña, o código de clase');
    await g.escribir(g.page.locator('#access-identity'),'estudiante.demo');
    await g.escribir(g.page.locator('#access-password'),'••••••••'.replace(/•/g,'x'));
    await g.clic(g.page.locator('#access-submit'),{pausa:1800});
    await g.page.waitForURL(/\/online/);await g.page.waitForLoadState('networkidle');
    await g.rotulo('Vista simple: el punto de partida','Abrí un ejemplo, creá un proyecto o abrí uno guardado');await g.wait(2600);
    await g.clic(g.page.locator('#workspace-view'),{pausa:900});
    await g.rotulo('Vista avanzada','Equipos, diagrama, propiedades y balances en un mismo espacio');await g.wait(2600);
    await g.sinRotulo();
  },
  async '2-ejemplo'(g){
    await g.editorCompleto();await g.empezar();
    await g.rotulo('Abrí uno de los 23 ejemplos','Cada caso trae su resolución paso a paso');
    await g.clic(g.page.locator('#examples-menu > summary'));
    await g.clic(g.page.locator('#examples-browser-button'),{pausa:1200});
    await g.clic(g.page.locator('#examples-dialog [data-example-filter="balances"]'),{pausa:1200});
    await g.clic(g.page.locator('#examples-dialog [data-example-filter="all"]'),{pausa:900});
    estado.ejemplo='MulticomponentBalance';
    await g.clic(g.page.locator('#examples-dialog [data-example-title="MulticomponentBalance"]'),{pausa:1500});
    await g.rotulo('06 · Balance multicomponente · NRTL','Tres alimentaciones, mezcla, división y mezcla final');await g.wait(2500);
    await g.clic(g.page.locator('#diagram .node[data-node="m1"]'),{pausa:2200});
    await g.rotulo('Propiedades del equipo seleccionado','Condiciones de operación y conexiones');await g.wait(2200);
    await g.sinRotulo();
  },
  async '3-armar'(g){
    await g.editorCompleto();await g.empezar();
    const p=g.page;estado.ejemplo='ArmarProceso';
    await g.rotulo('Armá tu propio proceso','Archivo → Nuevo proyecto');
    await g.clic(p.getByText('Archivo',{exact:true}).first(),{pausa:400});
    await g.clic(p.locator('#new-project-button'),{pausa:700});
    const nombre=p.locator('#new-project-name');await nombre.fill('');await g.escribir(nombre,'Calentamiento de agua');
    await g.rotulo('1 · Componentes y 2 · modelo de propiedades','Agua con tablas de vapor IAPWS-IF97');
    await g.escribir(p.locator('#new-component-search'),'Water');await g.wait(300);
    await g.clic(p.locator('#new-component-list button').filter({hasText:/^\W*Water\s*$/}).first(),{pausa:500});
    await g.clic(p.locator('#new-project-model'),{pausa:200});await p.keyboard.press('Escape');
    await p.locator('#new-project-model').selectOption({label:'Steam Tables (IAPWS-IF97)'});await g.wait(700);
    await g.clic(p.locator('#create-project'),{pausa:900});
    await g.rotulo('Arrastrá equipos y corrientes al diagrama');
    const lienzo=await p.locator('#canvas-wrap').boundingBox();
    async function soltar(tipo,x,y){
      const b=p.locator(`#palette button[data-type="${tipo}"]`).first();await b.scrollIntoViewIfNeeded();await g.mover(b);
      const bb=await b.boundingBox();await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2);await p.mouse.down();
      const destino=[lienzo.x+x,lienzo.y+y];
      await p.evaluate(([x,y])=>{const c=document.getElementById('guia-cursor');c.style.transition='transform .9s cubic-bezier(.4,0,.2,1)';c.style.transform=`translate(${x}px,${y}px)`;},destino);
      await p.mouse.move(destino[0],destino[1],{steps:30});await g.wait(250);await p.mouse.up();
      await p.evaluate(()=>{document.getElementById('guia-cursor').style.transition='';sessionStorage.setItem('guia-cursor',JSON.stringify([0,0]));});await g.wait(500);
    }
    await soltar('MaterialStream',130,200);
    await soltar('Heater',340,200);
    await soltar('MaterialStream',570,200);
    await soltar('EnergyStream',310,380);
    const id=async nombre=>p.locator(`#diagram [data-port][aria-label^="${nombre}:"]`).first().getAttribute('data-owner');
    const [f,h,s2,e]=[await id('Materia 1'),await id('Calentador 1'),await id('Materia 2'),await id('Energía 1')];
    const puerto=(owner,lado)=>p.locator(`#diagram [data-owner="${owner}"][data-port="${lado}"] .port-target`);
    await g.rotulo('Conectá: tocá una salida y después una entrada');
    for(const [a,la,b,lb] of [[f,'out',h,'in'],[h,'out',s2,'in'],[e,'out',h,'energy-in']]){await g.clic(puerto(a,la),{pausa:250});await g.clic(puerto(b,lb),{pausa:600});}
    await g.rotulo('Definí la alimentación','20 °C · 101,325 kPa · 1 kg/s de agua');
    await g.clic(p.locator(`#diagram .node[data-node="${f}"] path`).first(),{pausa:600});
    const campo=n=>p.locator(`#inspector [data-field="${n}"]`).first();
    for(const [n,v] of [['temperature_C','20'],['pressure_kPa','101.325'],['mass_flow','1']]){await campo(n).fill('');await g.escribir(campo(n),v);await campo(n).press('Tab');await g.wait(250);}
    await g.clic(p.locator('#inspector [data-stream-tab="composition"]'),{pausa:400});
    await campo('fraction:Water').fill('');await g.escribir(campo('fraction:Water'),'1');await campo('fraction:Water').press('Tab');await g.wait(600);
    await g.rotulo('Y la condición del calentador','Temperatura de salida 60 °C');
    await g.clic(p.locator(`#diagram .node[data-node="${h}"] path`).first(),{pausa:600});
    await campo('outlet_C').fill('');await g.escribir(campo('outlet_C'),'60');await campo('outlet_C').press('Tab');await g.wait(600);
    await g.rotulo('Calcular','DWSIM resuelve el calor que necesita el agua');
    await g.calcular();
    await g.clic(p.locator(`#diagram .node[data-node="${s2}"] path`).first(),{pausa:600});
    await g.rotulo('Listo: el proceso calculado','Seleccioná cualquier objeto para ver sus resultados');await g.wait(2600);
    await g.sinRotulo();
  },
  async '4-calcular'(g){
    await g.editorCompleto();estado.ejemplo='MulticomponentBalance';
    await g.page.locator('#file-input').setInputFiles({name:'proceso.json',mimeType:'application/json',buffer:await load('site/examples/MulticomponentBalance.json')});
    await g.page.locator('#diagram .node').first().waitFor();await g.wait(800);await g.empezar();
    await g.rotulo('Calcular resuelve el proceso con DWSIM','El motor de simulación de código abierto');
    await g.calcular();
    await g.rotulo('Cálculo correcto','Cada corriente muestra temperatura, presión y caudal');await g.wait(2600);
    await g.clic(g.page.locator('#results-panel').getByRole('button',{name:/Corrientes/}).first(),{pausa:2200});
    await g.rotulo('Balances y corrientes','Tablas exportables a CSV y Excel');await g.wait(2000);
    await g.clic(g.page.locator('#results-panel').getByRole('button',{name:/Balances/}).first(),{pausa:1500});
    await g.sinRotulo();
  },
  async '5-recorrido'(g){
    await g.editorCompleto();estado.ejemplo='MulticomponentBalance';
    await g.page.locator('#file-input').setInputFiles({name:'proceso.json',mimeType:'application/json',buffer:await load('site/examples/MulticomponentBalance.json')});
    await g.page.locator('#diagram .node').first().waitFor();
    await g.page.locator('#calculate-button').click();await g.page.waitForFunction(()=>document.querySelector('#calculate-button')?.dataset.state==='valid');await g.wait(600);await g.empezar();
    await g.rotulo('Explorar proceso','Recorre equipo por equipo y corriente por corriente');
    await g.clic(g.page.locator('#process-explorer-open'),{pausa:1800});
    for(let i=0;i<3;i++)await g.clic(g.page.locator('#process-explorer-next'),{pausa:1300});
    await g.rotulo('Cada etapa con su lectura','Variables, materia, energía y ecuaciones');
    await g.clic(g.page.locator('#process-explorer-expand'),{pausa:2600});
    await g.clic(g.page.locator('#process-explorer-next'),{pausa:2000});
    await g.clic(g.page.locator('#process-explorer-close'),{pausa:900});
    await g.sinRotulo();
  },
  async '6-equipos'(g){
    await g.editorCompleto();await g.empezar();
    await g.rotulo('Equipos y corrientes','Arrastralos al diagrama y conectalos');
    const paleta=g.page.locator('#palette');
    await g.mover(paleta,.5,.3);
    for(let i=0;i<4;i++){await paleta.evaluate(el=>(el.querySelector('.palette-scroll, .palette-list')||el).scrollBy({top:170,behavior:'smooth'}));await g.wait(900);}
    await g.rotulo('Nuevo proyecto: componentes y modelo','Paquetes de propiedades de DWSIM: NRTL, Peng-Robinson, IAPWS-IF97…');
    await g.clic(g.page.getByText('Archivo',{exact:true}).first(),{pausa:500});
    await g.clic(g.page.locator('#new-project-button'),{pausa:900});
    for(const c of ['Water','Ethanol']){
      const buscar=g.page.locator('#new-component-search');await buscar.fill('');
      await g.escribir(buscar,c);await g.wait(500);
      const item=g.page.locator('#new-component-list button').filter({hasText:new RegExp('^\\W*'+c+'\\s*$')}).first();
      if(await item.count())await g.clic(item,{pausa:600});
    }
    await g.clic(g.page.locator('#new-project-model'),{pausa:400});await g.page.keyboard.press('Escape');
    const modelos=await g.page.locator('#new-project-model option').allTextContents();
    for(const m of modelos.slice(0,4)){await g.page.locator('#new-project-model').selectOption({label:m});await g.wait(650);}
    await g.clic(g.page.locator('#cancel-project-bottom'),{pausa:600});
    await g.rotulo('Los casos cubren cada familia de equipos','Calentadores, flash, intercambiadores, compresores, reactores y columnas');await g.wait(1800);
    for(const id of ['HeaterWater','FlashDrum','HeatExchangerWater','CompressorNitrogen','RecycleWater','RigorousColumn','KineticReactors']){
      estado.ejemplo=id;
      const numero=await g.page.locator(`#examples-dialog .example-entry:has([data-example-title="${id}"])`).getAttribute('data-number');
      const titulo=(await g.page.locator(`#examples-dialog [data-example-title="${id}"]`).textContent()).trim();
      await g.page.locator('#file-input').setInputFiles({name:id+'.json',mimeType:'application/json',buffer:await load(`site/examples/${id}.json`)});
      await g.page.locator('#diagram .node').first().waitFor();await g.page.locator('#fit-button').click().catch(()=>{});
      await g.rotulo(`${numero} · ${titulo}`);await g.wait(900);
      if(await respuesta(id))await g.calcular().catch(async e=>{await g.page.screenshot({path:'/tmp/rec/fallo-'+id+'.png'});throw e;});
      await g.wait(1500);
    }
    await g.sinRotulo();
  },
  async '7-dinamico'(g){
    await g.editorCompleto();await g.empezar();
    await g.rotulo('20 · Llenado dinámico de un tanque','El nivel cambia con el tiempo');
    await g.abrirEjemplo('TankFillingDynamic');
    await g.rotulo('Régimen dinámico','DWSIM integra el balance de masa paso a paso');await g.wait(1200);
    await g.calcular();
    await g.page.locator('#charts-content').waitFor({timeout:8000}).catch(()=>{});
    await g.rotulo('La gráfica se arma al calcular','Nivel del tanque contra tiempo');await g.wait(2600);
    const play=g.page.locator('#charts-play');
    if(await play.isVisible().catch(()=>false)){await g.clic(play,{pausa:4500});}
    const y=g.page.locator('#charts-y');
    if(await y.isVisible().catch(()=>false)){const opciones=await y.locator('option').evaluateAll(o=>o.map(x=>x.value));const otra=opciones.find(v=>v!=='level_m'&&v!=='time_s');if(otra){await g.clic(y,{pausa:300});await y.selectOption(otra);await g.rotulo('Elegí qué variable graficar','Exportá la figura en SVG, PNG o los datos en CSV');await g.wait(2600);}}
    await g.sinRotulo();
  },
  async '8-guardar'(g){
    await g.editorCompleto();estado.ejemplo='MulticomponentBalance';
    await g.page.locator('#file-input').setInputFiles({name:'proceso.json',mimeType:'application/json',buffer:await load('site/examples/MulticomponentBalance.json')});
    await g.page.locator('#diagram .node').first().waitFor();
    await g.page.locator('#calculate-button').click();await g.page.waitForFunction(()=>document.querySelector('#calculate-button')?.dataset.state==='valid');await g.wait(600);await g.empezar();
    await g.rotulo('Guardar y compartir','Todo está en el menú Archivo');
    await g.clic(g.page.getByText('Archivo',{exact:true}).first(),{pausa:2400});
    await g.rotulo('Mis proyectos en la nube','Guardalos y retomalos desde cualquier computadora');
    await g.clic(g.page.locator('#cloud-save-menu, #cloud-projects-open').first(),{pausa:2600});
    await g.page.keyboard.press('Escape');await g.wait(500);
    await g.rotulo('Exportá el diagrama','SVG, PNG o PDF con enunciado, balances y tablas');
    await g.clic(g.page.locator('.diagram-export-tool').first(),{pausa:1200});
    await g.page.locator('#diagram-export-dialog [name=format]').selectOption('pdf');await g.wait(900);
    for(const n of ['equipment','balances','streams']){const c=g.page.locator(`#diagram-export-dialog [name=${n}]`);if(await c.isVisible())await g.clic(c,{pausa:350});}
    await g.wait(1600);
    await g.page.keyboard.press('Escape');await g.wait(400);
    await g.rotulo('Tablas a Excel o CSV y reporte PDF','Para el informe de la práctica');
    await g.clic(g.page.getByText('Archivo',{exact:true}).first(),{pausa:500});
    await g.mover(g.page.getByText(/Exportar tablas/).first());await g.wait(1200);await g.mover(g.page.getByText(/Reporte PDF/).first());await g.wait(1800);
    await g.page.keyboard.press('Escape');await g.sinRotulo();
  },
};

const pedidos=process.argv.slice(2);
await rm(temporal,{recursive:true,force:true});
for(const [nombre,fn] of Object.entries(capitulos))if(!pedidos.length||pedidos.some(p=>nombre.startsWith(p)))await escena(nombre,fn);
server.close();
