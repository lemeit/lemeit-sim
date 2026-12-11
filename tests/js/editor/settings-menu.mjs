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
test('monitor de motor accesible desde indicador del pie de página',()=>{
  assert.match(html,/id="connection-monitor-button"/);
  assert.match(html,/id="server-dialog"/);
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
test('Simple: la cuadrícula se activa con un botón del panel del diagrama, no desde Herramientas',()=>{
  assert.match(html,/<div class="diagram-toolbar">[^]*?id="tools-grid" class="simple-only diagram-grid-toggle"/);
  const tools=html.slice(html.indexOf('id="tools-menu"'),html.indexOf('id="help-menu"'));
  assert.doesNotMatch(tools,/tools-grid|Mostrar cuadrícula/);
  assert.match(js,/\$\('tools-grid'\)\.onclick=\(\)=>\$\('view-grid'\)\.click\(\)/);
  assert.match(js,/\['tools-grid',gridVisible\]/);
});
test('Explorar proceso usa lupa y no el triángulo de Calcular',()=>{
  const button=html.match(/<button id="process-explorer-open"[^]*?<\/button>/)[0];
  assert.match(button,/class="explorer-icon"[^]*?<circle/);
  assert.doesNotMatch(button,/M4 2\.5 12\.5 8 4 13\.5Z/);
});
