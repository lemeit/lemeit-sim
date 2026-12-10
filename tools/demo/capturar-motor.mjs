// Captura respuestas reales del motor DWSIM para grabar la guía en video del portal.
// Uso (con la vista local corriendo, por ejemplo .\start-local.ps1 en el puerto 5910):
//   node tools/demo/capturar-motor.mjs [http://127.0.0.1:5910]
// Abre cada ejemplo en el editor, pulsa Calcular y guarda en tools/demo/respuestas-motor/
// las respuestas de /api/* tal como las devolvió el motor. No modifica ningún resultado.
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base=(process.argv[2]||'http://127.0.0.1:5910').replace(/\/$/,'');
const out=new URL('./respuestas-motor/',import.meta.url);
const ejemplos=['MulticomponentBalance','HeaterWater','FlashDrum','HeatExchangerWater','CompressorNitrogen','ConversionReactor','RecycleWater','ShortcutColumn','RigorousColumn','KineticReactors','TankFillingDynamic'];
await mkdir(out,{recursive:true});
const browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{});
const page=await browser.newPage({viewport:{width:1280,height:800}});
let actual='inicio';const capturas={};
page.on('response',async response=>{
  const path=new URL(response.url()).pathname;
  if(!path.startsWith('/api/')||path.startsWith('/api/auth'))return;
  try{const body=await response.json();(capturas[actual]??={})[`${response.request().method()} ${path}`]={status:response.status(),request:response.request().postDataJSON?.()??null,body};}catch{}
});
const catalogo=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/catalog',{timeout:60000}).catch(()=>{});
await page.goto(base+'/index.html',{waitUntil:'load'});
await catalogo;
await page.waitForTimeout(2000);
await page.locator('#workspace-view').click().catch(()=>{});
const resumen=[];
for(const ejemplo of ejemplos){
  actual=ejemplo;
  try{
  await page.locator('#examples-menu > summary').click();
  await page.locator('#examples-browser-button').click();
  await page.locator(`[data-example-title="${ejemplo}"]`).click();
  const reemplazar=page.locator('#replace-example-dialog');
  if(await reemplazar.isVisible().catch(()=>false))await reemplazar.locator('#confirm-example').click();
  await page.locator('#diagram .node').first().waitFor();
  await page.waitForTimeout(800);
  await page.locator('#calculate-button').click();
  const estado=await page.waitForFunction(()=>{const s=document.querySelector('#calculate-button')?.dataset.state;return ['valid','failed'].includes(s)&&s;},null,{timeout:+(process.env.ESPERA||240000)}).then(h=>h.jsonValue()).catch(()=>'timeout');
  await page.waitForTimeout(1500);
  await writeFile(new URL(ejemplo+'.json',out),JSON.stringify(capturas[ejemplo]??{},null,1));
  resumen.push(`${ejemplo}: ${estado}`);console.log(ejemplo,estado);
  }catch(error){resumen.push(`${ejemplo}: error ${error.message.split('\n')[0]}`);console.log(ejemplo,'error');await page.keyboard.press('Escape');}
}
await writeFile(new URL('catalogo-y-estado.json',out),JSON.stringify(capturas.inicio??{},null,1));
await writeFile(new URL('resumen.txt',out),resumen.join('\n')+'\n');
await browser.close();
