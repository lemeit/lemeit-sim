import {authorize,authRoute,authorizeCalculation} from './auth.mjs';
import {projectRoute} from './projects.mjs';
// Los archivos estáticos se incorporan al publicar. Ninguna credencial va en ASSETS.
const ASSETS = /* ASSETS */ {};
const DESKTOP_DOWNLOAD_VERSION = /* DESKTOP_DOWNLOAD_VERSION */ null;
const FALLBACK_DOWNLOAD_VERSION = '0.54.30~alpha.3';
const downloadOrigin = 'https://packages.lemeit.ar/';
let verifiedDownloadVersion = FALLBACK_DOWNLOAD_VERSION;
let downloadCheckUntil = 0;

async function availableDesktopVersion(version) {
  if (!version || version === FALLBACK_DOWNLOAD_VERSION) return FALLBACK_DOWNLOAD_VERSION;
  if (Date.now() >= downloadCheckUntil) {
    const deb = 'simprox_'+version+'_amd64.deb';
    const kit = 'simprox_'+version+'-debian12-amd64-offline.tar.gz';
    const files = await Promise.all([deb, deb+'.sha256', kit, kit+'.sha256'].map(async (name) => {
      try {
        const response = await fetch(downloadOrigin+name, {method:'HEAD',redirect:'error',signal:AbortSignal.timeout(2500)});
        return response.status === 200 && Number(response.headers.get('Content-Length')) > 0;
      } catch {
        return false;
      }
    }));
    verifiedDownloadVersion = files.every(Boolean) ? version : FALLBACK_DOWNLOAD_VERSION;
    downloadCheckUntil = Date.now() + 60_000;
  }
  return verifiedDownloadVersion;
}
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://packages.lemeit.ar; media-src 'self' https://packages.lemeit.ar; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'";

function headers(type) {
  // Evitar que la inyección automática de analíticas contradiga la CSP del editor.
  return {'Content-Type':type,'Cache-Control':'no-store, no-transform','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':CSP,'Referrer-Policy':'strict-origin-when-cross-origin'};
}
function error(status, message) {
  return new Response(JSON.stringify({error:message}),{status,headers:headers('application/json; charset=utf-8')});
}
export async function handle(request, env, assets=ASSETS) {
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/auth/'))return authRoute(request,env);
  if(url.pathname.startsWith('/api/')) {
    const gate=await authorize(request,env);
    if(!gate.ok)return gate.response;
    if(url.pathname==='/api/projects'||url.pathname.startsWith('/api/projects/')){
      if(gate.session.role==='demo')return error(403,'En la demo los proyectos no se guardan en la nube. Descargá una copia (.json) o usá la biblioteca de este navegador.');
      return projectRoute(request,env,gate.session);
    }
    const catalog=url.pathname==='/api/catalog'&&request.method==='GET';
    const status=url.pathname==='/api/status'&&request.method==='GET';
    const calculate=url.pathname==='/api/simulate'&&request.method==='POST';
    const dynamicCapabilities=url.pathname==='/api/dynamics/capabilities'&&request.method==='GET';
    const dynamicTank=url.pathname==='/api/dynamics/tank'&&request.method==='POST';
    if(!catalog&&!status&&!calculate&&!dynamicCapabilities&&!dynamicTank)return error(404,'Operación no disponible.');
    const engineId=request.headers.get('X-SIM-Engine')||'windows';
    if(!['windows','debian','cloud'].includes(engineId))return error(400,'Motor de cálculo no reconocido.');
    const origin=request.headers.get('Origin');
    if(origin&&origin!==url.origin)return error(403,'Origen no autorizado.');
    if(request.headers.get('Sec-Fetch-Site')==='cross-site')return error(403,'Origen no autorizado.');
    let body;
    if(calculate||dynamicTank) {
      if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return error(415,'Se requiere JSON.');
      if(Number(request.headers.get('Content-Length')||0)>100000)return error(413,'El proceso supera los 100 kB.');
      // Limitar también los cuerpos sin Content-Length, sin almacenarlos sin límite.
      const reader=request.body?.getReader();if(!reader)return error(400,'Proceso vacío.');
      const chunks=[];let size=0;
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>100000){await reader.cancel();return error(413,'El proceso supera los 100 kB.');}chunks.push(value);}
      body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
      const quota=await authorizeCalculation(env,gate.session);
      if(!quota.ok)return quota.response;
    }
    const cloud=engineId==='cloud';
    const endpoint=cloud?env.CLOUD_ENGINE_URL:engineId==='debian'?env.DEBIAN_ENGINE_URL:env.ENGINE_URL;
    const key=cloud?env.CLOUD_ORIGIN_KEY:engineId==='debian'?env.DEBIAN_ORIGIN_KEY:env.ORIGIN_KEY;
    const label=cloud?'de nube (respaldo)':engineId==='debian'?'alternativo':'principal';
    if(!endpoint||!key)return error(503,`El motor ${label} no está configurado.`);
    const call=(target,secret,ms)=>fetch(target+url.pathname,{method:request.method,
        headers:{'Content-Type':'application/json','X-Origin-Key':secret,'Origin':url.origin,
          'User-Agent':request.headers.get('User-Agent')||'LemeitSim/0.2'},
        body,redirect:'manual',signal:AbortSignal.timeout(ms)});
    const isJson=response=>response.headers.get('Content-Type')?.includes('application/json');
    let upstream,failure=null;
    try{
      upstream=await call(endpoint,key,55000);
      if(!isJson(upstream))failure=`HTTP ${upstream.status}`;
    }catch(cause){
      failure=String(cause);
      console.warn(JSON.stringify({event:'engine_connection_failed',reason:failure}));
      // Un cálculo que agotó los 55 s no puede reintentarse: no queda tiempo.
      if(cause?.name==='TimeoutError')return error(503,`El motor ${label} no respondió a tiempo. Comprobá su conexión.${calculate||dynamicTank?' No se intentó calcular en otro motor.':''}`);
    }
    if(failure){
      // Respaldo opcional en la nube: solo si está configurado y únicamente cuando el motor elegido no se pudo contactar.
      // Solo para cálculos: las consultas de estado y catálogo deben mostrar el estado real del motor elegido, no el de la nube.
      if(!cloud&&(calculate||dynamicTank)&&env.CLOUD_ENGINE_URL&&env.CLOUD_ORIGIN_KEY){
        try{
          const backup=await call(env.CLOUD_ENGINE_URL,env.CLOUD_ORIGIN_KEY,40000);
          if(isJson(backup)){
            const out={...headers('application/json; charset=utf-8'),'X-SIM-Engine-Fallback':'cloud'};
            return new Response(backup.body,{status:backup.status,headers:out});
          }
        }catch(cause){console.warn(JSON.stringify({event:'cloud_engine_failed',reason:String(cause)}));}
      }
      return error(503,`El motor ${label} no está disponible (${failure}). Comprobá su conexión.${calculate||dynamicTank?' No se intentó calcular en otro motor.':''}`);
    }
    const out=headers('application/json; charset=utf-8');
    if(cloud)out['X-SIM-Engine-Fallback']='cloud';
    return new Response(upstream.body,{status:upstream.status,headers:out});
  }
  if(!['GET','HEAD'].includes(request.method))return error(405,'Método no disponible.');
  if(url.pathname==='/identidad.html')return Response.redirect(url.origin+'/portada.html',302);
  if(url.pathname==='/online/')return Response.redirect(url.origin+'/online'+url.search,302);
  const path=url.pathname==='/'?'/portada.html':url.pathname==='/online'?'/index.html':url.pathname;
  // La portada de acceso es pública; el resto, incluido el editor y el panel,
  // requiere una sesión vigente. No confiar en ocultar botones con JavaScript.
  const publicPaths=new Set(['/firma.html','/privacidad.html','/portada.html','/portada.css','/portada.js','/historia.html','/historia.js','/historia.css','/versiones.json','/lemeit-signature.css','/acceso.html','/acceso.css','/assets/sim-wordmark-pro-claro.svg','/assets/sim-wordmark-pro-oscuro.svg','/assets/icon-192.png','/assets/pwa-icon-192.png','/assets/pwa-icon-512.png','/assets/icon-512.png','/assets/icon-maskable-512.png','/acceso.js','/simprox-theme.css','/style.css','/theme-toggle.js','/favicon.ico','/assets/favicon.svg','/assets/tecito.svg','/assets/sim-wordmark.svg','/assets/sim-wordmark-lemeit.svg','/assets/sim-wordmark-lemeit-dark.svg','/assets/sim-logo.svg','/assets/welcome-flow.svg','/assets/welcome-brand.svg','/assets/debian-openlogo.svg','/licenses/NOTICE.md','/licenses/fuentes-debian-0.54.30-alpha.3.tsv','/creditos.html','/licenses/Asap-OFL.txt','/licenses/DWSIM-GPL-3.txt','/licenses/jsPDF-MIT.txt','/licenses/svg2pdf-MIT.txt','/manifest.webmanifest','/sw.js','/offline.html']);
  if(!publicPaths.has(path)){
    const gate=await authorize(request,env,['/admin.html','/admin-classes.js','/admin-accounts.js','/admin-groups.js'].includes(path)?'staff':path==='/admin-monitor.js'?'admin':'student');
    if(!gate.ok){
      if(path==='/index.html')return Response.redirect(url.origin+(url.pathname==='/online'?'/acceso.html?next=%2Fonline':'/acceso.html'),302);
      if(path==='/admin.html'&&[401,403].includes(gate.response.status))return Response.redirect(url.origin+'/acceso.html?role=admin',302);
      if(path.endsWith('.html')&&[401,403].includes(gate.response.status)){
        const login=new URL('/acceso.html',url);login.searchParams.set('next',path);
        return Response.redirect(login.toString(),302);
      }
      return gate.response;
    }
  }
  const asset=assets[path];
  if(!asset)return new Response('Página no encontrada',{status:404,headers:headers('text/plain; charset=utf-8')});
  const bytes=request.method==='HEAD'?null:Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0));
  if (path === '/portada.html' && bytes) {
    const version = await availableDesktopVersion(DESKTOP_DOWNLOAD_VERSION);
    const html = new TextDecoder().decode(bytes)
      .replaceAll(FALLBACK_DOWNLOAD_VERSION, version)
      .replaceAll('0.54.30 alpha 3',version.replace('~alpha.',' alpha '));
    return new Response(html,{headers:headers(asset.type)});
  }
  const assetHeaders=headers(asset.type);
  if(path==='/admin.html')assetHeaders['Content-Security-Policy']=CSP.replace("frame-ancestors 'none'","frame-ancestors 'self'");
  return new Response(bytes,{headers:assetHeaders});
}
export default {fetch(request,env){return handle(request,env);}};
