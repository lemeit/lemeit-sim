import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script = fs.readFileSync('site/download-notice.js', 'utf8');
const css = fs.readFileSync('site/download-notice.css', 'utf8');

test('el aviso de descarga es accesible, usa texto plano y se ve sobre diálogos modales', () => {
  assert.match(script, /a\[download\]/);
  assert.match(script, /role','status'/);
  assert.match(script, /Buscala en la carpeta Descargas/);
  assert.match(script, /showPopover/);
  assert.ok(!/inline|eval\(|innerHTML/.test(script), 'sin HTML dinámico: el nombre se inserta como texto');
  assert.match(css, /\.download-notice/);
});

test('la guía y el editor cargan el aviso', () => {
  for (const page of ['site/ejemplos.html', 'site/index.html']) {
    const html = fs.readFileSync(page, 'utf8');
    assert.match(html, /<script src="download-notice\.js\?v=[^"]+" defer><\/script>/, page);
    assert.match(html, /<link rel="stylesheet" href="download-notice\.css\?v=[^"]+">/, page);
  }
});

test('toda descarga del editor pasa por un enlace dentro del documento', () => {
  const files = ['site/app.js', 'site/chart-workspace.js', 'site/scientific-charts.js', 'site/tank-dynamics-ui.js', 'site/tank-dwsim-mode.js'];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    if (!/\.download\s*=/.test(source)) continue;
    assert.match(source, /document\.body\.append\(/, file + ': el enlace debe agregarse al documento antes de hacer clic');
  }
});
