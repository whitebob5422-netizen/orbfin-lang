// Optional browser checks. Run after `node build.cjs` with Playwright installed.
// CHROMIUM_PATH can point at a local browser instead of Playwright's download.
'use strict';
const proved=require('./proof.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const engine = require('orbfin').use(require('../extensions/factory.json'));
const editor = pathToFileURL(path.resolve(__dirname, '../dist/Orbfin-Images.html')).href;

async function launch() {
  let chromium;
  try { ({chromium} = require('playwright')); }
  catch (error) {
    throw new Error('Browser checks require the optional playwright package. Install it with npm install --no-save playwright.', {cause: error});
  }
  const candidates = process.env.CHROMIUM_PATH
    ? [process.env.CHROMIUM_PATH]
    : [undefined, ...[chromium.executablePath(), '/usr/bin/chromium'].filter(p => fs.existsSync(p))];
  const reasons = [];
  for (const executablePath of candidates) {
    try { return await chromium.launch({executablePath}); }
    catch (error) { reasons.push(error.message.split('\n')[0]); }
  }
  throw new Error('Chromium is unavailable. Run npx playwright install chromium or set CHROMIUM_PATH.\n' + reasons.join('\n'));
}

async function visit(browser, mobile, errors) {
  const page = await browser.newPage({
    viewport: mobile ? {width: 390, height: 844} : {width: 1440, height: 900},
    isMobile: mobile, hasTouch: mobile, acceptDownloads: true
  });
  page.setDefaultTimeout(7000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.goto(editor);
  await page.locator('#screen g[data-node="pc"]').waitFor();
  return page;
}

async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  assert.equal(await file.failure(), null);
  return fs.readFileSync(await file.path(), 'utf8');
}

async function desktop(page) {
  const source = page.locator('#source');
  const code = () => source.inputValue();
  const node = id => page.locator('#screen g[data-node="' + id + '"]');
  const label = page.locator('#guiLabel');
  const editLabel = async text => {
    await label.fill(text);
    await label.press('Enter');
  };
  const children = async () => engine.toJSON(await code()).nodes[0].children;
  const sample = await code();
  await node('pc').click();
  assert.equal(await label.inputValue(), '画像を判定する');
  await editLabel('画像の判定');
  assert.equal(await code(), sample.replace('画像を判定する', '画像の判定'));
  assert.match(await node('pc').textContent(), /画像の判定/);
  await page.selectOption('#guiShape', 'ellipse');
  assert.equal((await children())[1].type, 'ellipse');
  await node('pc').locator('ellipse').first().waitFor();
  const beforeColor = await code();
  await page.locator('button[data-color="mint"]:visible').click();
  assert.equal((await children())[1].color, 'mint');
  const colored = await code();
  await page.click('#guiUndo');
  assert.equal(await code(), beforeColor);
  await page.click('#guiRedo');
  assert.equal(await code(), colored);

  await node('pc').click();
  await page.click('#guiAdd');
  await page.click('[data-add="box"]');
  const added = await children();
  assert.equal(added.length, 4);
  assert.equal(added[2].type, 'box');
  assert.equal(new Set(added.map(n => n.id)).size, 4);
  await node(added[2].id).click();
  await page.click('#guiDelete');
  assert.deepEqual((await children()).map(n => n.id), ['camera', 'pc', 'check']);

  // Drag under the real fit transform. A reflow should change the sequence
  // of the authored nodes and regenerate the extension's automatic arrows.
  await node('pc').click();
  const a = await node('pc').boundingBox();
  const b = await node('check').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.77, b.y + b.height / 2, {steps: 16});
  await page.mouse.up();
  assert.deepEqual((await children()).map(n => n.id), ['camera', 'check', 'pc']);
  assert.doesNotMatch(await code(), /\b(at|offset|size)\s*=/);
  assert.equal(await page.locator('#screen [data-from="check"][data-to="pc"]').count(), 1);
  await page.click('#save');
  const packed = await download(page, '#savePack');
  const pack = JSON.parse(packed);
  assert.equal(pack.source, await code());
  assert.deepEqual(Object.keys(pack.assets).sort(), ['camera', 'parts']);
  assert.ok(pack.extension.concepts.inspectionLine);

  // Keep the comparison semantics, string escaping and comments intact.
  const compare = [
    '// 検査手順',
    'methods: compare {',
    '  manual: box "目視検査"   // 対象',
    '  auto: box "自動検査" color=mint',
    '}'
  ].join('\n');
  await source.fill(compare);
  await node('manual').dblclick();
  await page.waitForFunction(() => document.activeElement.id === 'guiLabel');
  const name = '拡大鏡で"目視"検査';
  await editLabel(name);
  const renamed = compare.replace('"目視検査"', JSON.stringify(name));
  assert.equal(await code(), renamed);
  assert.deepEqual(engine.describe(renamed).relations, [{from:'manual', kind:'compares', to:'auto'}]);
  await page.click('#save');
  const compared = await download(page, '#savePack');
  assert.equal(JSON.parse(compared).source, renamed);
  await source.fill(renamed.replace('自動検査', '検査機'));
  await node('auto').getByText('検査機').waitFor();
  await node('auto').click();
  assert.equal(await label.inputValue(), '検査機');

  // A stale preview of malformed code must never overwrite the user's draft.
  const invalid = renamed.slice(0, -1);
  await source.fill(invalid);
  await page.locator('#problem').waitFor();
  assert.ok(await page.locator('#export').isDisabled());
  const stale = await node('manual').boundingBox();
  if (stale) await page.mouse.click(stale.x + stale.width / 2, stale.y + stale.height / 2);
  assert.equal(await code(), invalid);
  assert.ok(!await label.isVisible() || await label.isDisabled() || !await label.isEditable());
  const reopen = async (text, expected) => {
    await page.setInputFiles('#file', {name:'check.orbfinpack.json', mimeType:'application/json', buffer:Buffer.from(text)});
    await page.waitForFunction(value => document.querySelector('#source').value === value, expected);
    await page.locator('#problem').waitFor({state:'hidden'});
  };
  await reopen(compared, renamed);
  await node('manual').click();
  assert.equal(await label.inputValue(), name);
  await page.click('#guiConnect');
  await node('auto').click();
  const edge = page.locator('#screen g[data-edge="0"]');
  await edge.click();
  await editLabel('確認');
  const wire = engine.toJSON(await code()).edges[0];
  assert.deepEqual([wire.fromNode, wire.kind, wire.toNode, wire.text], ['manual','->','auto','確認']);
  const svg = await download(page, '#export');
  const normalized = s => s.replace(/od\d+_/g, 'od_');
  assert.equal(normalized(svg), normalized(engine.render(await code())), 'SVG export must exclude editor controls');
  await edge.click();
  await page.click('#guiDelete');
  assert.equal(await code(), renamed);
  await page.click('#guiNew');
  assert.notEqual(await code(), renamed);
  await reopen(packed, pack.source);
  await node('check').waitFor();
  assert.equal(await page.locator('#screen [data-from="check"][data-to="pc"]').count(), 1);
  assert.equal(await page.locator('#screen svg image').count(), 2);
  await node('pc').click();
  assert.equal(await label.inputValue(), '画像の判定');
}

// Notes on a page that uses a master are measured on the resolved page.
async function annotations(page) {
  await page.setInputFiles('#file', path.resolve(__dirname, '../examples/annotated-report.orbfin'));
  const note = page.locator('#screen g[data-node="n4"]');
  await note.waitFor();
  const lines = async () => (await page.inputValue('#source')).split('\n');
  const before = await lines();
  const r = await note.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + 30, r.y + r.height / 2 - 20, {steps: 6});
  await page.mouse.up();
  const changed = (await lines()).filter(line => !before.includes(line));
  assert.equal(changed.length, 1);
  assert.match(changed[0], /^n4: note "先に連絡" labels next .*offset=\[-?\d+,-?\d+\]/);
}

async function touch(page) {
  const pc = page.locator('#screen g[data-node="pc"]');
  await pc.tap();
  const label = page.locator('#guiLabel');
  assert.ok(await page.evaluate(() => {
    const line = document.querySelector('#guiLine').getBoundingClientRect();
    const code = document.querySelector('#source').getBoundingClientRect();
    return line.top >= code.top && line.bottom <= code.bottom;
  }), 'The selected line should be visible on a phone');
  await label.fill('判定');
  await label.blur();
  await pc.getByText('判定', {exact:true}).waitFor();
  assert.match(await page.inputValue('#source'), /pc:\s+box "判定"/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Mobile page overflows horizontally');
}

async function interactions(page) {
  const source = page.locator('#source');
  const code = () => source.inputValue();
  const node = id => page.locator('#screen g[data-node="' + id + '"]');
  const drag = async (el, dx, dy) => {
    const r = await el.boundingBox();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:8});
    await page.mouse.up();
  };
  // Blur may replace the SVG before the new selection has received pointerup.
  await node('pc').dblclick();
  await page.fill('#guiLabel','検査 PC');
  await node('check').click();
  assert.equal(await page.innerText('#guiId'), 'check');
  assert.match(await code(), /pc: box "検査 PC"/);
  const pageOne = await code();
  await page.click('#next');
  assert.ok(await page.isDisabled('#guiUndo'), 'Page two has independent history');
  await page.click('#prev');
  assert.equal(await code(),pageOne);
  await page.click('#guiUndo');
  assert.doesNotMatch(await code(), /pc: box "検査 PC"/);

  await page.click('#guiNew');
  await page.click('#guiDelete');
  assert.equal((await code()).trim(),'');
  assert.equal(await page.locator('#screen [data-node]').count(),0);
  assert.equal(await page.isVisible('#problem'), false);
  await page.click('#guiAdd');
  await page.click('[data-add=diamond]');
  assert.equal(engine.toJSON(await code()).nodes[0].type,'diamond');
  await page.keyboard.press('Control+z');
  assert.equal((await code()).trim(),'');
  await page.keyboard.press('Control+Shift+z');
  assert.equal(engine.toJSON(await code()).nodes[0].type,'diamond');

  await source.fill('a: box "A" at=[100,100] size=[110,50] // keep\nb: box "B" at=[250,100]\nc: box "C" at=[400,100]\na -> b');
  await node('a').waitFor();
  await drag(node('a'),-32,25);
  const moved = engine.toJSON(await code()).nodes[0];
  assert.ok(moved.at[0]<100&&moved.at[1]>100);
  assert.match(await code(),/\/\/ keep/);
  await drag(page.locator('#guiHandle'),12,8);
  const resized = engine.toJSON(await code()).nodes[0];
  assert.ok(resized.size[0]>110 && resized.size[1]>50);
  await page.click('#guiAutoSize');
  assert.equal(engine.toJSON(await code()).nodes[0].size,undefined);
  const beforeDelete = await code();
  await page.click('#guiDelete');
  assert.equal(await code(),beforeDelete,'Must protect referenced nodes');
  const location = await page.locator('#screen [data-edge="0"] path').last().evaluate(path => {
    const point = path.getPointAtLength(path.getTotalLength()/2).matrixTransform(path.getScreenCTM());
    return [point.x, point.y];
  });
  await page.mouse.click(...location);
  assert.ok(!await page.isVisible('#guiBold')&&!await page.isVisible('#guiSolid'));
  await page.selectOption('#guiTo','c');
  await page.selectOption('#guiKind','<->');
  const wire=engine.toJSON(await code()).edges[0];
  assert.equal(wire.toNode,'c');
  assert.equal(wire.kind,'<->');
  await page.click('#treeTab');
  assert.ok(await page.isDisabled('#guiAdd'));
  await page.click('#codeTab');
  assert.equal(engine.toJSON(await code()).edges[0].kind,'<->');

  await page.goto(pathToFileURL(path.resolve(__dirname,'../docs/Orbfin-Manual.html')).href);
  await page.click('#editor');
  const guide=page.frameLocator('#studio iframe');
  await guide.locator('#screen [data-node="pc"]').click();
  await guide.locator('#guiLabel').fill('検査結果');
  await guide.locator('#guiLabel').press('Enter');
  assert.match(await guide.locator('#source').inputValue(),/pc: box "検査結果"/);
}

async function run() {
  const browser = await launch();
  const errors = [];
  try {
    await desktop(await visit(browser, false, errors));
    await touch(await visit(browser, true, errors));
    await interactions(await visit(browser, false, errors));
    await annotations(await visit(browser, false, errors));
    assert.deepEqual(errors, [], 'Unexpected browser errors');
    proved('LANG-13');console.log('Orbfin GUI: desktop, touch, source sync, history, drag, connections, save/reopen and SVG export passed.');
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
