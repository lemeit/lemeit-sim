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
test('Diagnóstico se abre desde Ayuda (visible en modo Simple) y desde el aviso de error',()=>{
  assert.match(html,/<summary>Ayuda<\/summary>[^]*?id="help-diagnostics-button"/);
  assert.match(js,/\$\('help-diagnostics-button'\)\.onclick=openDiagnostics/);
  assert.match(js,/link\.textContent='Ver detalle'/);
  assert.doesNotMatch(js,/Más detalles en Herramientas/);
  const simple=read('simple-view.css');
  assert.match(simple,/\.app-menus > :not\([^)]*#help-menu/);
});
test('Desktop también ofrece Diagnóstico en su menú Ayuda',()=>{
  assert.match(read('desktop-shell.js'),/button\('Diagnóstico del proyecto…',\(\)=>\$\('diagnostics-button'\)\.click\(\)\)/);
});
