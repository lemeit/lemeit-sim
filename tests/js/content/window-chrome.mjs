import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../../site/'+p,import.meta.url),'utf8');
test('todos los botones de cierre usan el ícono estándar y no una × de texto',()=>{
  for(const file of ['index.html','admin.html','desktop-shell.js']){
    const text=read(file);
    assert.doesNotMatch(text,/<button[^>]*(close|Cerrar)[^>]*>\s*×\s*<\/button>/,file);
  }
});
test('la hoja común de ventanas se carga en el portal y en administración',()=>{
  for(const file of ['index.html','admin.html'])assert.match(read(file),/window-chrome\.css/,file);
  const css=read('window-chrome.css');
  assert.match(css,/#examples-dialog/);assert.match(css,/\.dialog-body\{overflow:auto/);
});
