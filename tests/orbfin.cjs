'use strict';
const proved=require('./proof.cjs');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const Orbfin = require('orbfin');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const assets = require('../examples/assets.json');
const factory = require('orbfin/factory.json');
const engine = Orbfin.use(factory);

// Verify the editor embedded in the offline guide, including its image assets.
const html = read('docs/Orbfin-Manual.html');
const editor = read('dist/Orbfin-Images.html');
const embedded = html.match(/<script>const PROGRAM=(.*),SNIPPETS=(\[.*\]);/);
assert.ok(embedded, 'Missing offline editor');
assert.ok(JSON.parse(embedded[1]) === editor, 'Guide contains a stale editor');
assert.doesNotMatch(html, /\/\*@(EDITOR|CAMERA|PARTS)@\*\//);
const snippets = JSON.parse(embedded[2]);
assert.equal(snippets.length, 18);
for (const source of snippets) {
  for (const page of engine.pages(source)) assert.ok(engine.render(page, assets).startsWith('<svg'));
}
const browser = {};
vm.runInNewContext(read('dist/orbfin.js'), browser);
assert.equal(browser.Orbfin.version, Orbfin.version);
assert.equal(browser.Draw, undefined);
for (const file of fs.readdirSync(path.join(root, 'dist')).filter(f => f.endsWith('.html'))) {
  const page = read('dist/' + file);
  assert.ok(page.includes('<title>Orbfin'), file);
  for (const [, script] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(script, {filename: file});
}

// Load both generations of files. All CLI output uses the new suffix.
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbfin-'));
try {
  const run = (file, data) => {
    const dest = path.join(temp, file + '-out');
    const input = path.join(temp, file);
    fs.writeFileSync(input, data);
    execFileSync(process.execPath, [path.join(root, 'cli.cjs'), input, dest]);
    const names = fs.readdirSync(dest).sort();
    assert.deepEqual(names, ['page-01.json', 'page-01.orbfin', 'page-01.svg']);
    return names.map(name => fs.readFileSync(path.join(dest, name), 'utf8'));
  };
  const pack = JSON.parse(read('examples/inspection.orbfinpack.json'));
  assert.equal(pack.format, 'orbfinpack');
  const outputs = run('photo.orbfinpack.json', JSON.stringify(pack));
  assert.ok(outputs[2].includes('data:image/'));
  assert.deepEqual(JSON.parse(outputs[0]), engine.describe(pack.source, pack.assets));
  const legacy = {...pack, format: 'drawpack'};
  assert.deepEqual(run('photo.drawpack.json', JSON.stringify(legacy)), outputs);
  const source = 'figure structure "Inspection"\ncamera: box "Camera"\npc: box "PC"\ncamera -> pc "Image"';
  assert.deepEqual(run('page.draw', source), run('page.orbfin', source));
} finally {
  fs.rmSync(temp, {recursive: true, force: true});
}
proved('LANG-12');console.log('Orbfin package, offline guide, browser bundle and legacy CLI imports passed.');
