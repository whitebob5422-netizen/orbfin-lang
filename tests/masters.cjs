'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const D=require('../dist/orbfin.cjs');
const preamble=`// Header declarations
master brand { // ignore } and {{notAKey}}
  slide size=[930,600] background=#FFFFFF
  heading: text "{{title}}" at=[50,50] align=left bold
  subtitle: text "{{section}}　{{subtitle}}" at=[50,90] align=left
  counter: text "{{page}} / {{pages}}" at=[880,565] align=right
  credit: text "{{footer}}" at=[50,565] align=left // {{footer}}
}
// Nested layout
master second {
  slide 16:9
  banner: row {
    one: text "Local BI"
    two: text "{{title}} // { }"
  }
}`;
const first=`figure report "構造の概要"
use brand section="01" // テキスト
  subtitle="Studioで作ったレポート" footer="Local BI Studio"
report: box "Viewer" at=[450,300]
report -> heading`;
const second=`figure slide "別紙"
use second
unit: box "B" at=[40,40]`;
const third='figure slide "独自のページ"\nslide 4:3\nbody: text "No master"';
const source=preamble+'\n'+[first,second,third].join('\n---\n');
const deck=D.readDeck('\uFEFF'+source.replaceAll('\n','\r\n'));
assert.equal(deck.preamble,preamble);
assert.deepEqual(deck.masters,['brand','second']);
assert.deepEqual(deck.pages,[first,second,third]);
assert.deepEqual(deck.resolved,D.pages(source));
assert.deepEqual(deck.resolved,D.pages(preamble+'\n---\n'+deck.pages.join('\n---\n')));
assert.equal(deck.resolved[2],third);
const b=deck.bindings[0];
assert.equal(b.name,'brand');
assert.deepEqual([b.start,b.end],[2,3]);
assert.equal(b.fields.footer,'Local BI Studio');
assert.deepEqual(b.body,[1,null,null,null,null,null,4,5]);
assert.deepEqual(b.master,[null,3,4,5,6,7,null,null]);
assert.equal(deck.bindings[2].name,null);
for(const [i,page] of deck.resolved.entries()){
  assert.ok(D.render(page).startsWith('<svg'));
  assert.deepEqual(D.toJSON(page),D.toJSON(D.format(page)));
  for(const [k,row] of page.split('\n').entries()){
    const rawLine=deck.bindings[i].body[k];
    if(rawLine)assert.equal(row,deck.pages[i].split('\n')[rawLine-1]);
    else assert.ok(deck.bindings[i].master[k]);
  }
}
const slide=D.toJSON(deck.resolved[0]);
assert.equal(slide.nodes[0].text,'構造の概要');
assert.equal(slide.nodes[1].text,'01　Studioで作ったレポート');
assert.equal(slide.nodes[2].text,'01 / 03');
assert.equal(D.toJSON(deck.resolved[1]).nodes[0].children[1].text,'別紙 // { }');
assert.ok(D.readDeck(preamble+'\n'+first,{page:12,pages:103}).resolved[0].includes('"12 / 103"'));
// Values must survive quotation and be inserted exactly once, never reparsed.
const tricky='" // }\nnext: box "injected"\n---\n{{pages}} $& \\ <script>';
const test=preamble+'\n'+first.replace('"Local BI Studio"',()=>JSON.stringify(tricky));
const title=D.pages(test)[0];
assert.equal(D.toJSON(title).nodes[3].text,tricky);
assert.equal(D.toJSON(title).nodes.length,5);
assert.ok(!D.render(title).includes('<script>'));
const legacy='  master: box "use demo"\nuse : text "master demo {"\nmaster -> use\nuse -- master // master foo {\r\n --- \r\n// use fake\nshape: box';
assert.deepEqual(D.pages(legacy),legacy.replace(/\r\n?/g,'\n').split(/^[ \t]*---[ \t]*$/m).map(s=>s.trim()));
for(const broken of [
  'use absent', 'master empty {\n}', 'master unfinished {\n slide 16:9',
  'master bad {\n slide 16:9\n---\n}',
  'master hidden {\n use brand\n}', 'master bad {\n a -> b\n}',
  preamble+'\n'+preamble, first+'\n'+preamble,
  preamble+'\nuse second', preamble+'\nuse brand section="no footer"',
  preamble+'\n'+second+'\nuse brand', preamble+'\n'+second+'\nuse second',
  preamble+'\n'+second.replace('use second','a: box\nuse second'),
  preamble+'\n'+second.replace('use second','use second foo=123'),
  preamble+'\n'+second.replace('use second','use second x="a" x="b"'),
  preamble+'\n'+second.replace('use second','use second __proto__="bad"'),
  preamble+'\n'+second.replace('use second','use second pages="12"'),
  source.replace('{{title}}','{{f()}}'),
  source.replace('at=[50,50]','at={{position}}'),
  source.replace('"Local BI Studio"','"bad\\q"')
])assert.throws(()=>D.pages(broken),e=>e instanceof SyntaxError&&e.line>0);
assert.throws(()=>D.readDeck(source,{page:3,pages:2}),/page/);
assert.throws(()=>D.pages(123),TypeError);
proved('LANG-10');console.log('Slide masters passed: composition, line mapping, nested blocks, explicit use, numbering, quoting and validation.');
