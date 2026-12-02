import {checkRelease} from './check-release.mjs';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const mime={'.webmanifest':'application/manifest+json; charset=utf-8','.ico':'image/x-icon','.ttf':'font/ttf','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.md':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8'};
async function collect(dir,prefix=''){
  const out={};for(const entry of await readdir(dir,{withFileTypes:true})){
    const key=prefix+'/'+entry.name,file=path.join(dir,entry.name);
    if(entry.isDirectory())Object.assign(out,await collect(file,key));
    else out[key]={type:mime[path.extname(entry.name)]||'application/octet-stream',data:(await readFile(file)).toString('base64')};
  }return out;
}
await checkRelease();
const desktopManifest=await readFile(path.join(root,'desktop/src-tauri/Cargo.toml'),'utf8');
const desktopDownloadVersion=desktopManifest.match(/^version = ["'](\d+\.\d+\.\d+)-alpha\.(\d+)["']/m);
if(!desktopDownloadVersion)throw Error('Versión Desktop inválida para las descargas Debian.');

const assets=await collect(path.join(root,'site'));
// Build sin bundler: incluir el módulo de autenticación dentro del Worker único.
const auth=(await readFile(path.join(root,'deploy/auth.mjs'),'utf8'))
  .replaceAll('export async function ','async function ')
  .replace('export {configured};','');
const projects=(await readFile(path.join(root,'deploy/projects.mjs'),'utf8')).replace('export async function projectRoute','async function projectRoute');
const source=(await readFile(path.join(root,'deploy/worker.mjs'),'utf8'))
   .replace("import {authorize,authRoute,authorizeCalculation} from './auth.mjs';",auth)
   .replace("import {projectRoute} from './projects.mjs';",projects)
  .replace('/* ASSETS */ {}',JSON.stringify(assets))
  .replace('/* DESKTOP_DOWNLOAD_VERSION */ null',JSON.stringify(desktopDownloadVersion[1]+'~alpha.'+desktopDownloadVersion[2]));
await mkdir(path.join(root,'.build'),{recursive:true});
await writeFile(path.join(root,'.build/worker.mjs'),source);
console.log(`Worker preparado: ${Object.keys(assets).length} archivos, ${Buffer.byteLength(source)} bytes. No se publicó.`);
