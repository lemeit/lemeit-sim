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
test('Simple ofrece Nuevo proyecto y Compuestos y modelo en la barra',()=>{
  assert.match(html,/class="simple-only simple-setup"[^]*?id="simple-new"[^]*?id="simple-compounds"[^]*?id="simple-add"/);
  assert.match(html,/id="compounds-model-select"/);
  assert.match(js,/\$\('simple-new'\)\.onclick=newProject/);
  assert.match(js,/\$\('compound-button'\)\.onclick=\$\('simple-compounds'\)\.onclick=/);
});
