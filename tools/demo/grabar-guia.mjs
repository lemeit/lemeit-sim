// Graba la guía en video de SimProX Online que muestra la portada.
// La interfaz es la real (site/). Los resultados son respuestas del motor DWSIM
// guardadas con tools/demo/capturar-motor.mjs (tools/demo/respuestas-motor/) o,
// para el ejemplo 06, el resultado real de tests/fixtures/example6-results.json.
// Uso: node tools/demo/grabar-guia.mjs [capitulo...]   → media/guia/v3/*.webm, *.mp4, *.jpg
// Los videos no viajan dentro del Worker: el flujo «Publicar guía en video» los sube a
// packages.lemeit.ar/guia/v3/. Al regrabar con cambios, usar una carpeta nueva (v4…).
import {once} from 'node:events';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';

const root=new URL('../../',import.meta.url);
const load=path=>readFile(new URL(path,root));
const salida=new URL('media/guia/v3/',root),temporal=new URL('.build/guia/',root);
const W=1280,H=720;
let catalog=await load('site/catalog-cache.json'),estadoMotor=null;
try{const real=JSON.parse(await load('tools/demo/respuestas-motor/catalogo-y-estado.json'));catalog=JSON.stringify(real['GET /api/catalog'].body);estadoMotor=real['GET /api/status'].body;}catch{}
// Solo para preparar solicitudes antes de tener el estado real del motor actual: nunca para grabar la versión final.
if(process.env.MOTOR_PROVISORIO&&estadoMotor){const min=(await load('site/index.html')).toString().match(/data-gateway-min-version="([^"]+)"/)[1];estadoMotor={...estadoMotor,gateway_version:min,supported_equipment:[...new Set([...estadoMotor.supported_equipment,'Evaporator'])]};}
const respuestas={};
async function respuesta(ejemplo){
  if(respuestas[ejemplo]!==undefined)return respuestas[ejemplo];
  try{respuestas[ejemplo]=JSON.parse(await load(`tools/demo/respuestas-motor/${ejemplo}.json`));}
  catch{respuestas[ejemplo]=ejemplo==='MulticomponentBalance'?{'POST /api/simulate':{status:200,body:JSON.parse(await load('tests/fixtures/example6-results.json'))}}:null;}
  return respuestas[ejemplo];
}
const types={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml',json:'application/json',ttf:'font/ttf',png:'image/png',webm:'video/webm',mp4:'video/mp4',jpg:'image/jpeg',ico:'image/x-icon',webmanifest:'application/manifest+json'};
const estado={sesion:true,rol:'student',ejemplo:'MulticomponentBalance',proyectos:[]};
const ahora=()=>Math.floor(Date.now()/1000);
const json=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data));};
const server=createServer(async (req,res)=>{
  const url=new URL(req.url,'http://localhost');let path=url.pathname;
  const cuerpo=async()=>{let s='';for await(const c of req)s+=c;return s?JSON.parse(s):null;};
  try{
    if(path==='/api/auth/me')return json(res,estado.sesion?{authenticated:true,role:estado.rol,student_name:estado.rol==='demo'?undefined:'Estudiante',class_name:'Operaciones Unitarias · demostración',expires_at:ahora()+5400,server_time:ahora(),class_expires_at:ahora()+5400}:{authenticated:false});
    if(path==='/api/auth/login'){const {username}=await cuerpo();estado.sesion=true;estado.rol=username==='demo'?'demo':'student';return json(res,{role:estado.rol});}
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
      if(enviado&&(process.env.GUARDAR_SOLICITUDES||!r?.[clave])){await mkdir(new URL('tools/demo/solicitudes/',root),{recursive:true});await writeFile(new URL(`tools/demo/solicitudes/${estado.ejemplo}.json`,root),JSON.stringify({path,body:enviado},null,1));}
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
    if(path==='/portada.html')body=body.toString().replaceAll('https://packages.lemeit.ar/guia/v3/','/guia-local/');
    res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]??'application/octet-stream'});res.end(body);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base=`http://127.0.0.1:${server.address().port}`;

// Cursor y subtítulos visibles en el video (Playwright no graba el puntero del sistema).
const decorado=`(()=>{if(location.pathname==='/')HTMLMediaElement.prototype.play=function(){return Promise.resolve();};const add=()=>{if(document.getElementById('guia-cursor'))return;const st=document.createElement('style');st.textContent='#guia-cursor{position:fixed;z-index:2147483647;left:0;top:0;width:26px;height:26px;pointer-events:none;transition:transform .6s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 1px 2px #0006)}#guia-cursor.down svg{transform:scale(.82)}#guia-cursor::after{content:"";position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;background:#e0700066;opacity:0;transform:scale(.3)}#guia-cursor.down::after{opacity:1;transform:scale(1);transition:all .15s}#guia-caption{position:fixed;z-index:2147483646;left:50%;bottom:44px;transform:translateX(-50%);max-width:80%;padding:.55em 1.1em;background:#102322e8;color:#fff;font:600 20px/1.35 system-ui,sans-serif;border-left:4px solid #e07000;pointer-events:none;opacity:0;transition:opacity .35s}#guia-caption.on{opacity:1}#guia-caption small{display:block;font-weight:500;font-size:15px;color:#cfe3dd}';document.head.append(st);const c=document.createElement('div');c.id='guia-cursor';c.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l6.5 19 2.6-7.6L21 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';const p=JSON.parse(sessionStorage.getItem('guia-cursor')||'[640,360]');c.style.transition='none';c.style.transform='translate('+p[0]+'px,'+p[1]+'px)';document.body.append(c);requestAnimationFrame(()=>c.style.transition='');const cap=document.createElement('div');cap.id='guia-caption';document.body.append(cap);};if(document.body)add();else document.addEventListener('DOMContentLoaded',add);})();`;

async function escena(nombre,ejecutar){
  estado.sesion=true;estado.rol='student';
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
    async calcular(){await api.clic(page.locator('#calculate-button'),{pausa:200});await page.waitForFunction(()=>['valid','failed'].includes(document.querySelector('#calculate-button')?.dataset.state),null,{timeout:20000}).catch(e=>{if(!process.env.GUARDAR_SOLICITUDES)throw e;});await wait(900);},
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

// Utilidades compartidas por los capítulos.
async function soltarEn(g,tipo,x,y){
  const p=g.page,lienzo=await p.locator('#canvas-wrap').boundingBox();
  const b=p.locator(`#palette button[data-type="${tipo}"]`).first();await b.scrollIntoViewIfNeeded();await g.mover(b);
  const bb=await b.boundingBox();await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2);await p.mouse.down();
  const destino=[lienzo.x+x,lienzo.y+y];
  await p.evaluate(([x,y])=>{const c=document.getElementById('guia-cursor');c.style.transition='transform .9s cubic-bezier(.4,0,.2,1)';c.style.transform=`translate(${x}px,${y}px)`;},destino);
  await p.mouse.move(destino[0],destino[1],{steps:30});await g.wait(250);await p.mouse.up();
  await p.evaluate(([x,y])=>{document.getElementById('guia-cursor').style.transition='';sessionStorage.setItem('guia-cursor',JSON.stringify([x,y]));},destino);await g.wait(500);
}
const idDe=async(p,nombre)=>p.locator(`#diagram [data-port][aria-label^="${nombre}:"]`).first().getAttribute('data-owner');
const puerto=(p,owner,lado)=>p.locator(`#diagram [data-owner="${owner}"][data-port="${lado}"] .port-target`);
const campo=(p,n)=>p.locator(`#inspector [data-field="${n}"]`).first();
async function completar(g,n,v){const c=campo(g.page,n);await c.fill('');await g.escribir(c,v);await c.press('Tab');await g.wait(250);}
const nodo=(p,id)=>p.locator(`#diagram .node[data-node="${id}"] path`).first();
async function cargar(g,id){
  estado.ejemplo=id;
  await g.page.locator('#file-input').setInputFiles({name:id+'.json',mimeType:'application/json',buffer:await load(`site/examples/${id}.json`)});
  await g.page.locator('#diagram .node').first().waitFor();await g.wait(700);
}
async function calculadoSinVer(g,id){
  await cargar(g,id);
  await g.page.locator('#calculate-button').click();
  await g.page.waitForFunction(()=>['valid','failed'].includes(document.querySelector('#calculate-button')?.dataset.state),null,{timeout:20000});await g.wait(600);
}
const simple=async g=>{await g.page.goto(base+'/online',{waitUntil:'networkidle'});await g.wait(600);};

const capitulos={
  // ───────────── Modo Simple ─────────────
  async 's1-ingreso'(g){
    estado.sesion=false;
    await g.page.goto(base+'/',{waitUntil:'networkidle'});await g.empezar();
    await g.rotulo('Portada de SimProX','sim.lemeit.ar');await g.wait(1400);
    await g.clic(g.page.locator('.portada-acciones .action[href="/online"]'),{pausa:1100});
    await g.rotulo('Ingresá con el usuario y la clave de tu docente','¿Todavía no tenés acceso? Probá la demo');
    await g.mover(g.page.locator('#access-identity'));await g.wait(900);
    await g.clic(g.page.locator('#access-demo-button'),{pausa:1600});
    await g.page.waitForURL(/\/online/);await g.page.waitForLoadState('networkidle');
    await g.page.locator('#demo-welcome').waitFor();await g.wait(600);
    await g.rotulo('La demo dura una hora','Sin cuenta: sirve para conocer el simulador');await g.wait(2600);
    await g.clic(g.page.locator('#demo-welcome .dialog-actions button'),{pausa:900});
    await g.rotulo('Modo Simple: el punto de partida','Abrí un ejemplo, creá un proyecto o abrí uno guardado');await g.wait(2800);
    await g.mover(g.page.locator('#workspace-view'),.25);
    await g.rotulo('Simple o Avanzado','Cambiá de modo cuando quieras, sin perder el proyecto');await g.wait(2400);
    await g.sinRotulo();
  },
  async 's2-ejemplo'(g){
    await simple(g);await g.empezar();const p=g.page;
    await g.rotulo('Abrí un ejemplo','En Simple están los 17 que se calculan en este modo');
    await g.clic(p.locator('[data-start="examples"]'),{pausa:1400});
    await g.clic(p.locator('#examples-dialog [data-example-filter="energia"]'),{pausa:1100});
    await g.clic(p.locator('#examples-dialog [data-example-filter="all"]'),{pausa:700});
    estado.ejemplo='HeaterWater';
    await g.clic(p.locator('#examples-dialog [data-example-title="HeaterWater"]'),{pausa:1300});
    if(await p.locator('#replace-example-dialog').isVisible())await g.clic(p.locator('#confirm-example'));
    await p.locator('#diagram .node').first().waitFor();
    await g.rotulo('02 · Calentamiento de agua','Agua de 25 °C calentada en un calentador');await g.wait(2000);
    await g.rotulo('Calcular','DWSIM resuelve el proceso');
    await g.calcular();
    await g.rotulo('Listo','Cada corriente muestra temperatura, presión y caudal');await g.wait(2800);
    await g.sinRotulo();
  },
  async 's3-armar'(g){
    await simple(g);await g.empezar();const p=g.page;estado.ejemplo='ArmarSimple';
    await g.rotulo('Armá tu propio proceso','Nuevo proyecto');
    await g.clic(p.locator('[data-start="new"]'),{pausa:900});
    const nombre=p.locator('#new-project-name');await nombre.fill('');await g.escribir(nombre,'Calentamiento de agua');
    await g.rotulo('Elegí el fluido','SimProX elige el modelo termodinámico por vos');
    await g.clic(p.locator('#new-fluid-options [data-fluid-choice="agua"]'),{pausa:1100});
    await g.clic(p.locator('#create-project'),{pausa:900});
    await g.rotulo('Agregá equipos y corrientes','Arrastralos al diagrama');
    await g.clic(p.locator('#simple-add'),{pausa:900});
    await soltarEn(g,'MaterialStream',150,230);
    await soltarEn(g,'Heater',380,230);
    await soltarEn(g,'MaterialStream',620,230);
    await soltarEn(g,'EnergyStream',350,420);
    if(await p.locator('#simple-add[aria-pressed="true"]').count())await g.clic(p.locator('#simple-add'),{pausa:500});
    const [f,h,s2,e]=[await idDe(p,'Materia 1'),await idDe(p,'Calentador 1'),await idDe(p,'Materia 2'),await idDe(p,'Energía 1')];
    await g.rotulo('Conectá: tocá una salida y después una entrada');
    for(const [a,la,b,lb] of [[f,'out',h,'in'],[h,'out',s2,'in'],[e,'out',h,'energy-in']]){await g.clic(puerto(p,a,la),{pausa:250});await g.clic(puerto(p,b,lb),{pausa:600});}
    await g.rotulo('Definí la alimentación','20 °C · 101,325 kPa · 1 kg/s de agua');
    await g.clic(nodo(p,f),{pausa:600});
    for(const [n,v] of [['temperature_C','20'],['pressure_kPa','101.325'],['mass_flow','1']])await completar(g,n,v);
    await g.clic(p.locator('#inspector [data-stream-tab="composition"]'),{pausa:400});
    await completar(g,'fraction:Water','1');await g.wait(400);
    await g.rotulo('Y la condición del calentador','Temperatura de salida 60 °C');
    await g.clic(nodo(p,h),{pausa:600});
    await completar(g,'outlet_C','60');await g.wait(400);
    await g.rotulo('Calcular','DWSIM resuelve el calor que necesita el agua');
    await g.calcular();
    await g.clic(nodo(p,s2),{pausa:600});
    await g.rotulo('Listo: el proceso calculado','Tocá cualquier objeto para ver sus resultados');await g.wait(2600);
    await g.sinRotulo();
  },
  async 's4-resultados'(g){
    await simple(g);await calculadoSinVer(g,'MulticomponentBalance');await g.empezar();const p=g.page;
    await g.rotulo('06 · Balance multicomponente','Ya calculado: veamos los resultados');await g.wait(1800);
    await g.rotulo('Balances y corrientes','Herramientas → Balances y corrientes');
    await g.clic(p.getByText('Herramientas',{exact:true}).first(),{pausa:500});
    await g.clic(p.locator('#tools-balances'),{pausa:1800});
    await g.rotulo('Entrada y salida de cada equipo','Se exportan a CSV o Excel');await g.wait(1600);
    await g.clic(p.locator('#results-panel').getByRole('button',{name:/^Corrientes$/}).first(),{pausa:2200});
    await g.rotulo('Gráficas','Herramientas → Gráficas');
    await g.clic(p.getByText('Herramientas',{exact:true}).first(),{pausa:500});
    await g.clic(p.locator('#charts-menu-open'),{pausa:2400});
    await g.rotulo('Una gráfica lista para el informe','Descargala en PNG');await g.wait(2000);
    await g.clic(p.locator('#charts-close'),{pausa:600});
    await g.sinRotulo();
  },
  async 's5-explorar'(g){
    await simple(g);await calculadoSinVer(g,'MulticomponentBalance');await g.empezar();const p=g.page;
    await g.rotulo('Explorar proceso','Recorre el proceso objeto por objeto');
    await g.clic(p.locator('#process-explorer-open'),{pausa:1600});
    await g.rotulo('Antes de ver el resultado, pensá qué esperás','Después mostralo y comparalo');await g.wait(1800);
    const ocultar=p.locator('#process-explorer-panel').getByRole('button',{name:/resultado/i}).first();
    if(await ocultar.isVisible().catch(()=>false))await g.clic(ocultar,{pausa:1200});
    for(let i=0;i<2;i++)await g.clic(p.locator('#process-explorer-next'),{pausa:1300});
    await g.rotulo('Resumen, Materia y Energía','Tres lecturas de cada etapa');
    for(const n of ['Materia','Energía','Resumen']){const b=p.locator('#process-explorer-panel [data-explorer-view]').filter({hasText:n}).first();if(await b.isVisible().catch(()=>false))await g.clic(b,{pausa:1500});}
    await g.clic(p.locator('#process-explorer-next'),{pausa:1500});
    await g.clic(p.locator('#process-explorer-close'),{pausa:800});
    await g.sinRotulo();
  },
  async 's6-fluidos'(g){
    await simple(g);await g.empezar();const p=g.page;
    await g.rotulo('Cada proyecto empieza por el fluido','Agua, mezclas, aire, gas natural, agua de mar, soluciones…');
    await g.clic(p.locator('[data-start="new"]'),{pausa:900});
    for(const f of ['agua-etanol','agua-de-mar','agua-azucar']){const b=p.locator(`#new-fluid-options [data-fluid-choice="${f}"]`);if(await b.count())await g.clic(b,{pausa:900});}
    await g.clic(p.locator('#cancel-project-bottom'),{pausa:700});
    await g.rotulo('Agua de mar en un evaporador','Ejemplo de desalación');
    await g.abrirEjemplo('SeawaterEvaporator');
    await g.rotulo('El fluido se cambia en Compuestos y modelo');
    await g.clic(p.locator('#simple-compounds'),{pausa:1800});
    await p.keyboard.press('Escape');await g.wait(500);
    await g.rotulo('Calcular','El evaporador concentra la salmuera');
    await g.calcular();
    const evap=p.locator('#diagram .node[data-type="Evaporator"] path, #diagram .node:has(title:text-matches("Evaporador","i")) path').first();
    if(await evap.count())await g.clic(evap,{pausa:600});
    await g.rotulo('Listo','Agua evaporada, salmuera y calor del evaporador');await g.wait(2800);
    await g.sinRotulo();
  },
  async 's7-guardar'(g){
    await simple(g);await calculadoSinVer(g,'MulticomponentBalance');await g.empezar();const p=g.page;
    await g.rotulo('Guardar y exportar','Todo está en el menú Archivo');
    await g.clic(p.getByText('Archivo',{exact:true}).first(),{pausa:2000});
    await g.rotulo('Mis proyectos en la nube','Guardalos y retomalos desde cualquier computadora');
    await g.mover(p.locator('#cloud-save-menu'));await g.wait(1200);
    await g.clic(p.locator('#cloud-projects-open'),{pausa:2200});
    await p.keyboard.press('Escape');await g.wait(500);
    await g.rotulo('Exportá el diagrama','SVG o PNG para tu informe');
    await g.clic(p.getByText('Archivo',{exact:true}).first(),{pausa:500});
    await g.clic(p.locator('#file-menu [data-diagram-export]'),{pausa:1400});
    const formato=p.locator('#diagram-export-dialog [name=format]');
    if(await formato.isVisible().catch(()=>false)){await formato.selectOption('png').catch(()=>{});await g.wait(1200);}
    await p.keyboard.press('Escape');await g.wait(400);
    await g.rotulo('Y las tablas a Excel o CSV');
    await g.clic(p.getByText('Archivo',{exact:true}).first(),{pausa:500});
    await g.mover(p.locator('#file-menu [data-export="all"]'));await g.wait(1800);
    await p.keyboard.press('Escape');await g.sinRotulo();
  },

  // ───────────── Modo Avanzado ─────────────
  async 'a1-avanzado'(g){
    await simple(g);await cargar(g,'HeatExchangerWater');await g.empezar();const p=g.page;
    await g.rotulo('Un intercambiador de calor es un equipo de Avanzado','Simple avisa y te ofrece pasar');
    await g.clic(p.locator('#calculate-button'),{pausa:1400});
    const pasar=p.locator('#notice .notice-advanced');
    if(await pasar.isVisible().catch(()=>false)){await g.rotulo('Pasar a Avanzado','El proyecto sigue igual');await g.wait(1200);await g.clic(pasar,{pausa:1400});}
    else await g.clic(p.locator('#workspace-view'),{pausa:1400});
    await g.rotulo('Modo Avanzado','Biblioteca completa, propiedades y balances a la vista');await g.wait(2200);
    await g.calcular();
    await g.rotulo('Listo','Y con el interruptor volvés a Simple cuando quieras');
    await g.mover(p.locator('#workspace-view'),.25);await g.wait(2400);
    await g.sinRotulo();
  },
  async 'a2-compuestos'(g){
    await g.editorCompleto();await g.empezar();const p=g.page;
    await g.rotulo('Nuevo proyecto en Avanzado','Elegís los compuestos y el modelo vos');
    await g.clic(p.getByText('Archivo',{exact:true}).first(),{pausa:500});
    await g.clic(p.locator('#new-project-button'),{pausa:900});
    await g.rotulo('Catálogo completo de DWSIM','Buscá por nombre, hasta 8 compuestos');
    for(const c of ['Water','Ethanol','Acetone']){
      const buscar=p.locator('#new-component-search');await buscar.fill('');await g.escribir(buscar,c);await g.wait(400);
      const item=p.locator('#new-component-list button').filter({hasText:new RegExp('^\\W*'+c+'\\s*$')}).first();
      if(await item.count())await g.clic(item,{pausa:600});
    }
    await g.rotulo('Modelo de propiedades','NRTL, UNIQUAC, Peng-Robinson, SRK, IAPWS-IF97…');
    await g.clic(p.locator('#new-project-model'),{pausa:400});await p.keyboard.press('Escape');
    const modelos=await p.locator('#new-project-model option').allTextContents();
    for(const m of modelos.slice(0,4)){await p.locator('#new-project-model').selectOption({label:m});await g.wait(650);}
    await p.locator('#new-project-model').selectOption({label:'NRTL'}).catch(()=>{});await g.wait(800);
    await g.clic(p.locator('#cancel-project-bottom'),{pausa:600});
    await g.sinRotulo();
  },
  async 'a3-equipos'(g){
    await g.editorCompleto();await g.empezar();const p=g.page;
    await g.rotulo('Equipos de Avanzado','Intercambiadores, reactores, columnas rigurosas, reciclos');
    const paleta=p.locator('#palette');await g.mover(paleta,.5,.3);
    for(let i=0;i<3;i++){await paleta.evaluate(el=>(el.querySelector('.palette-scroll, .palette-list')||el).scrollBy({top:170,behavior:'smooth'}));await g.wait(800);}
    for(const id of ['HeatExchangerWater','KineticReactors','RigorousColumn','RecycleWater']){
      await cargar(g,id);await p.locator('#fit-button').click().catch(()=>{});
      const numero=await p.locator(`#examples-dialog .example-entry:has([data-example-title="${id}"])`).getAttribute('data-number').catch(()=>'');
      const titulo=(await p.locator(`#examples-dialog [data-example-title="${id}"]`).textContent().catch(()=>id)).trim();
      await g.rotulo(`${numero} · ${titulo}`);await g.wait(900);
      await g.calcular();await g.wait(1500);
    }
    await g.sinRotulo();
  },
  async 'a4-dinamico'(g){
    await g.editorCompleto();await g.empezar();const p=g.page;
    await g.rotulo('20 · Llenado dinámico de un tanque','El nivel cambia con el tiempo');
    await g.abrirEjemplo('TankFillingDynamic');
    await g.rotulo('Régimen dinámico','DWSIM integra el balance de masa paso a paso');await g.wait(1200);
    await g.calcular();
    await p.locator('#charts-content').waitFor({timeout:8000}).catch(()=>{});
    await g.rotulo('La gráfica se arma al calcular','Nivel del tanque contra tiempo');await g.wait(2600);
    const play=p.locator('#charts-play');
    if(await play.isVisible().catch(()=>false))await g.clic(play,{pausa:4500});
    const y=p.locator('#charts-y');
    if(await y.isVisible().catch(()=>false)){const opciones=await y.locator('option').evaluateAll(o=>o.map(x=>x.value));const otra=opciones.find(v=>v!=='level_m'&&v!=='time_s');if(otra){await g.clic(y,{pausa:300});await y.selectOption(otra);await g.rotulo('Elegí qué variable graficar','Exportá la figura en SVG, PNG o los datos en CSV');await g.wait(2600);}}
    await g.sinRotulo();
  },
  async 'a5-explorar'(g){
    await g.editorCompleto();await calculadoSinVer(g,'MulticomponentBalance');await g.empezar();const p=g.page;
    await g.rotulo('Explorar proceso en Avanzado','Con ecuaciones y reproducción automática');
    await g.clic(p.locator('#process-explorer-open'),{pausa:1800});
    for(let i=0;i<2;i++)await g.clic(p.locator('#process-explorer-next'),{pausa:1300});
    await g.rotulo('Cada etapa con su lectura','Variables, materia, energía y ecuaciones');
    const expandir=p.locator('#process-explorer-expand');
    if(await expandir.isVisible().catch(()=>false))await g.clic(expandir,{pausa:2600});
    const play=p.locator('#process-explorer-play');
    if(await play.isVisible().catch(()=>false)){await g.rotulo('Reproducir','Avanza solo, a la velocidad que elijas');await g.clic(play,{pausa:4200});await play.click().catch(()=>{});}
    else await g.clic(p.locator('#process-explorer-next'),{pausa:2000});
    await g.clic(p.locator('#process-explorer-close'),{pausa:900});
    await g.sinRotulo();
  },
  async 'a6-reporte'(g){
    await g.editorCompleto();await calculadoSinVer(g,'MulticomponentBalance');await g.empezar();const p=g.page;
    await g.rotulo('Reporte PDF','Diagrama, enunciado, balances y tablas en un documento');
    await g.clic(p.getByText('Archivo',{exact:true}).first(),{pausa:900});
    await g.clic(p.locator('.diagram-export-tool').first(),{pausa:1200}).catch(async()=>{await g.clic(p.locator('#file-menu [data-diagram-export]'),{pausa:1200});});
    await p.locator('#diagram-export-dialog [name=format]').selectOption('pdf').catch(()=>{});await g.wait(900);
    for(const n of ['equipment','balances','streams']){const c=p.locator(`#diagram-export-dialog [name=${n}]`);if(await c.isVisible().catch(()=>false))await g.clic(c,{pausa:350});}
    await g.wait(1600);
    await p.keyboard.press('Escape');await g.wait(400);
    await g.rotulo('Tablas a Excel o CSV','Para el informe de la práctica');
    await g.clic(p.getByText('Archivo',{exact:true}).first(),{pausa:500});
    await g.clic(p.locator('#file-menu [data-export="all"]'),{pausa:2200});
    await p.keyboard.press('Escape');await g.wait(400);
    await g.rotulo('Diagnóstico del proyecto','Herramientas → Diagnóstico: revisa datos y conexiones');
    await g.clic(p.getByText('Herramientas',{exact:true}).first(),{pausa:500});
    await g.clic(p.locator('#diagnostics-button'),{pausa:2400});
    await p.keyboard.press('Escape');await g.sinRotulo();
  },
};

const pedidos=process.argv.slice(2);
await rm(temporal,{recursive:true,force:true});
for(const [nombre,fn] of Object.entries(capitulos))if(!pedidos.length||pedidos.some(p=>nombre.startsWith(p)))await escena(nombre,fn);
server.close();
