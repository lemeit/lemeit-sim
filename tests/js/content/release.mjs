import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateRelease,checkRelease} from '../../../deploy/check-release.mjs';
import {readFileSync} from 'node:fs';
test('la entrega tiene versión y cambios coherentes en Acerca de e historial',async()=>{assert.match(await checkRelease(),/^\d+\.\d+\.\d+$/);});
test('se comprueban por separado la versión de SimProX y la revisión web',()=>{
  const html='<html data-portal-version="0.2.0"><dialog id="about-dialog"><strong data-desktop-version="0.1.1">0.1.1</strong><strong data-online-version="0.2.0">0.2.0</strong><ul><li>Cambio</li></ul></dialog>';
  const history='## 0.2.0 — fecha';
  assert.equal(validateRelease(html,history,history,'0.1.1'),'0.1.1');
  assert.throws(()=>validateRelease(html,history,history,'0.1.2'),/Acerca de/);
  assert.throws(()=>validateRelease(html,'## 0.2.1 — fecha',history,'0.1.1'),/revisión web/);
  assert.throws(()=>validateRelease(html,history,'otra copia','0.1.1'),/historial/);
});

test('el selector de motores se ubica solo en el footer, sin ocupar la barra de cálculo',()=>{
  const html=readFileSync(new URL('../../../site/index.html',import.meta.url),'utf8');
  const footer=html.match(/<footer class="site-footer">([\s\S]*?)<\/footer>/)?.[1]||'';
  const bar=html.match(/<section class="command-bar"[^>]*>([\s\S]*?)<\/section>/)?.[1]||'';
  assert.match(footer,/<select id="engine-select"/);
  assert.doesNotMatch(bar,/id="engine-select"/);
  assert.equal((html.match(/id="engine-select"/g)||[]).length,1);
  assert.match(footer,/id="connection-monitor-button"/);
});

test('footer compacto con enlaces accesibles y sin salto de línea',()=>{
  const html=readFileSync(new URL('../../../site/index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../../../site/style.css',import.meta.url),'utf8');
  const footer=html.match(/<footer class="site-footer">([\s\S]*?)<\/footer>/)?.[1]||'';
  assert.match(footer,/id="connection-monitor-button"/);
  assert.match(footer,/id="engine-select"/);
  assert.match(footer,/<details class="footer-info">/);
  assert.match(footer,/Componentes y licencias/);
  assert.match(css,/\.site-footer \.footer-service\{[^}]*flex-wrap:nowrap/);
  assert.match(css,/\.sim-shell footer\.site-footer\{[^}]*flex-wrap:nowrap/);
});
