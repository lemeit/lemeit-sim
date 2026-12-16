import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../../../site/'+path,import.meta.url),'utf8');
const html=read('index.html'),js=read('app.js');

test('el menú de herramientas conserva configuración y diagnóstico del proyecto',()=>{
  assert.match(html,/id="settings-button"/);
  assert.match(html,/id="settings-dialog"/);
  assert.match(html,/<summary>Herramientas<\/summary>[^]*?id="diagnostics-button"/);
  assert.doesNotMatch(html,/id="menu-validate"/);
  assert.match(html,/Decimales de las tablas en pantalla<input id="settings-digits"/);
  assert.match(js,/\$\('settings-button'\)\.onclick/);
});
test('monitor de motor accesible desde indicador del pie de página, dentro de Estado de motores',()=>{
  assert.match(html,/id="connection-monitor-button"/);
  assert.doesNotMatch(html,/id="server-dialog"/);
  assert.match(html,/<dialog id="services-dialog"[^]*?id="server-monitor"[^]*?id="connection-console"[^]*?id="motors"[^]*?<\/dialog>/);
  assert.match(js,/\$\('services-button'\)/);
  assert.match(js,/\$\('connection-monitor-button'\)\.onclick/);
  assert.doesNotMatch(js,/\$\('server-status-button'\)/);
});
test('referencias a elementos de menú existentes',()=>{
  const bind=js.slice(js.indexOf('function bindWorkspaceTools(){'));
  for (const [,id] of bind.matchAll(/\$\('([^']+)'\)\.onclick/g)){
    assert.ok(html.includes('id="'+id+'"'),id+' no existe en index.html');
  }
});
test('Herramientas reúne Gráficas, Balances y Diagnóstico, también en modo Simple',()=>{
  const tools=html.slice(html.indexOf('id="tools-menu"'),html.indexOf('id="help-menu"'));
  for (const id of ['charts-menu-open','tools-balances','diagnostics-button']) assert.match(tools,new RegExp('id="'+id+'"'));
  assert.ok(html.indexOf('id="tools-menu"')<html.indexOf('id="help-menu"'),'Ayuda queda al final de los menús');
  assert.ok(html.indexOf('id="examples-menu"')<html.indexOf('id="tools-menu"'));
  assert.doesNotMatch(html,/help-diagnostics-button/);
  assert.match(js,/link\.textContent='Ver detalle'/);
  const simple=read('simple-view.css');
  assert.match(simple,/\.app-menus > :not\([^)]*#tools-menu[^)]*#help-menu/);
  assert.match(simple,/#tools-menu \.tools-advanced/);
  const view=read('simple-view.js');
  assert.doesNotMatch(view,/headerActions\.append\(helpMenu\)/,'Ayuda ya no se muda al extremo derecho en Simple');
});
test('Desktop deja Diagnóstico en Herramientas y no lo repite en Ayuda',()=>{
  assert.doesNotMatch(read('desktop-shell.js'),/Diagnóstico del proyecto/);
});
test('Simple: nombre, Compuestos y modelo y Equipos en la barra; Nuevo proyecto solo en Archivo',()=>{
  assert.match(html,/class="simple-only simple-setup"[^]*?id="simple-compounds"[^]*?id="simple-add"/);
  assert.doesNotMatch(html,/id="simple-new"/,'Nuevo proyecto no se repite en la barra de Simple');
  assert.match(html,/id="new-project-button">Nuevo proyecto</);
  assert.match(html,/id="compounds-model-select"/);
  assert.match(js,/\$\('compound-button'\)\.onclick=\$\('simple-compounds'\)\.onclick=/);
});
test('Ficha del proyecto: un solo botón y una sola entrada de menú (sin «Datos del rótulo» duplicado)',()=>{
  assert.doesNotMatch(html,/report-label-tool|Datos del rótulo…|Editar ficha y actividad/);
  assert.match(html,/id="project-editor-menu"[^>]*>Ficha del proyecto…</);
  assert.match(html,/id="exercise-open"[^>]*>Ficha del proyecto…</);
  assert.match(html,/data-project-tab="report"[^>]*>Rótulo e informe</);
});
test('Simple: la cuadrícula es un interruptor discreto dentro del diagrama, no un menú',()=>{
  assert.match(html,/<div id="canvas-wrap" class="canvas-wrap">[^]*?id="tools-grid" class="simple-only grid-switch"[^>]*role="switch"/);
  assert.doesNotMatch(html.slice(html.indexOf('<div class="diagram-toolbar">'),html.indexOf('id="canvas-wrap"')),/tools-grid/);
  const tools=html.slice(html.indexOf('id="tools-menu"'),html.indexOf('id="help-menu"'));
  assert.doesNotMatch(tools,/tools-grid|Mostrar cuadrícula/);
  assert.match(js,/\$\('tools-grid'\)\.onclick=\(\)=>\$\('view-grid'\)\.click\(\)/);
  assert.match(js,/\['tools-grid',gridVisible\]/);
  assert.match(js,/role'\)==='switch'\)button\.setAttribute\('aria-checked'/);
  assert.match(read('simple-view.css'),/\.grid-switch\{position:absolute;right:14px;bottom:10px/);
});
test('Simple: Herramientas deja solo Gráficas y Balances; lo técnico queda en Avanzado',()=>{
  const tools=html.slice(html.indexOf('id="tools-menu"'),html.indexOf('id="help-menu"'));
  assert.match(tools,/id="diagnostics-button" class="advanced-only"/);
  assert.match(html,/id="report-pdf-menu" class="advanced-only"/);
  assert.match(html,/id="local-projects-open" class="advanced-only"/);
  assert.match(read('simple-view.css'),/body\[data-workspace-view="simple"\] \.advanced-only,/);
  const shell=read('desktop-shell.js');
  assert.match(shell,/button\('Catálogo[^']*',[^)]*,true\)/);
});
test('Explorar proceso usa lupa y no el triángulo de Calcular',()=>{
  const button=html.match(/<button id="process-explorer-open"[^]*?<\/button>/)[0];
  assert.match(button,/class="explorer-icon"[^]*?<circle/);
  assert.doesNotMatch(button,/M4 2\.5 12\.5 8 4 13\.5Z/);
});
test('la portada de SimProX está en Ayuda y Acerca de, en Simple y Avanzado, Online y Desktop',()=>{
  const help=html.slice(html.indexOf('id="help-menu"'),html.indexOf('</details></nav>'));
  const link=help.match(/<a id="help-portal-link"[^>]*>Portada de SimProX<\/a>/)?.[0];
  assert.ok(link,'falta la portada en Ayuda');
  assert.doesNotMatch(link,/advanced-only|desktop-hidden/);
  const about=html.match(/<dialog id="about-dialog"[^]*?<\/dialog>/)[0];
  const aboutLink=about.match(/<a id="about-portal-link"[^>]*>Portada de SimProX<\/a>/)?.[0];
  assert.ok(aboutLink,'falta la portada en Acerca de');
  assert.doesNotMatch(aboutLink,/advanced-only|desktop-hidden/);
  const shell=read('desktop-shell.js');
  assert.match(shell,/PORTAL_URL='https:\/\/sim\.lemeit\.ar\/'/);
  assert.match(shell,/external\('Portada de SimProX',PORTAL_URL,false\)/);
  assert.match(shell,/#about-portal-link[^]*?portal\.href=PORTAL_URL/);
  const capability=JSON.parse(readFileSync(new URL('../../../desktop/src-tauri/capabilities/desktop-window.json',import.meta.url),'utf8'));
  const opener=capability.permissions.find(p=>p.identifier==='opener:allow-open-url');
  assert.ok(opener.allow.some(rule=>rule.url==='https://sim.lemeit.ar/'));
});
