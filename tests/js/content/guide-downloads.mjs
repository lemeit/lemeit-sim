import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('la guía avisa al descargar archivos y el aviso es accesible', () => {
  const html = fs.readFileSync('site/ejemplos.html', 'utf8');
  const script = fs.readFileSync('site/guide-downloads.js', 'utf8');
  assert.match(html, /<script src="guide-downloads\.js\?v=[^"]+" defer><\/script>/);
  assert.match(script, /a\[download\]/);
  assert.match(script, /role','status'/);
  assert.match(script, /Buscala en la carpeta Descargas/);
  assert.ok(!/inline|eval\(|innerHTML/.test(script), 'sin HTML dinámico: el nombre se inserta como texto');
});
