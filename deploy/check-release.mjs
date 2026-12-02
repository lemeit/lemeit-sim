import {readFile} from 'node:fs/promises';
export function validateRelease(html,history,servedHistory,desktopVersion,onlinePages=[]){
  const about=html.match(/<dialog id="about-dialog">([\s\S]*?)<\/dialog>/)?.[1]||'';
  const visible=about.match(/data-desktop-version="([^"]+)"/)?.[1];
  const latest=history.match(/^## (\d+\.\d+\.\d+) —/m)?.[1];
  const revision=html.match(/data-portal-version="([^"]+)"/)?.[1];
  if(!visible||visible!==desktopVersion)throw new Error('Actualizar Acerca de: la versión de SimProX debe coincidir con Desktop.');
  if(!revision||revision!==latest)throw new Error('La revisión web debe coincidir con la última entrada del historial.');
  if([about,...onlinePages].some(page=>page.match(/data-online-version="([^"]+)"/)?.[1]!==revision))throw new Error('Actualizar la versión Online en Acerca de, ingreso y portada.');
  if(onlinePages.length&&!onlinePages[0].includes('Revisión del portal · '+revision+'</small>'))throw new Error('Actualizar la revisión visible en el pie de la portada.');
  if(history!==servedHistory)throw new Error('El historial servido no coincide con docs/CHANGELOG.md.');
  if(!/<ul>[\s\S]*?<li>/.test(about))throw new Error('Acerca de debe incluir los cambios de la versión.');
  return visible;
}
export async function checkRelease(){const [html,history,served,manifest,landing,access]=await Promise.all(['../site/index.html','../docs/CHANGELOG.md','../site/CHANGELOG.md','../desktop/src-tauri/Cargo.toml','../site/portada.html','../site/acceso.html'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));return validateRelease(html,history,served,manifest.match(/^version = "(\d+\.\d+\.\d+)/m)?.[1],[landing,access]);}
