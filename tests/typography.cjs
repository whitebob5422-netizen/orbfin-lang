'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict');
const D=require('../dist/orbfin.cjs');
const label=(text,props='')=>'p: text '+JSON.stringify(text)+' '+props;
const shape=src=>D.parse(src).shapes[0];
const svg=src=>D.render(src).replace(/od\d+_/g,'od_');
function roundTrip(src){
  const expected=svg(src);
  for(const other of [D.format(src),D.toJSON(src),D.expand(src)])assert.equal(svg(other),expected);
}

// Three full-width characters fit. Move one character with the comma.
const ja=label('一二三、四','at=[20,20] wrap=60 font=20 leading=1.6 align=left');
const p=shape(ja);
assert.equal(p.text,'一二\n三、四');
assert.deepEqual(p.paragraph.widths,[40,60]);
assert.equal(p.h,64);
assert.equal(p.x-p.w/2,20);
assert.match(svg(ja),/aria-label="一二三、四"/);
assert.match(svg(ja),/<tspan x="-32" y="-9">一二<\/tspan><tspan x="-32" y="23">三、四<\/tspan>/);
assert.equal(D.describe(ja).nodes[0].text,'一二三、四');
roundTrip(ja);
const wrap=(text,w)=>shape(label(text,'wrap='+w+' font=20')).text;
assert.equal(wrap('都道「府県」に',60),'都道\n「府\n県」に');
assert.equal(wrap('あ\n\nい\n',60),'あ\n\nい\n');
assert.equal(wrap('売上 LocalBI 集計',110),'売上\nLocalBI\n集計');
assert.equal(wrap('👻ほ\u3099👩‍💻🇯🇵',20),'👻\nほ\u3099\n👩‍💻\n🇯🇵');
assert.equal(wrap('abcdef',28),'ab\ncd\nef');

// Across breaks, every segment of a rich span retains its chosen styles.
const raw='あ[重要重要](#5948D6,bold,mono)い';
const rich=label(raw,'rich wrap=60 font=20 leading=2 align=right highlight=yellow');
const stack='a: stack {\n  '+rich+'\n  q: text "next"\n}';
const [a,b]=D.parse(stack).shapes;
assert.equal(a.text,'あ重要\n重要い');
assert.equal(a.h,80);
assert.ok(a.y+a.h/2<b.y-b.h/2);
assert.equal(D.toJSON(D.expand(stack)).nodes[0].text,raw);
const report=D.describe(stack).nodes.find(n=>n.id==='p');
assert.equal(report.text,'あ重要重要い');
assert.deepEqual(report.lines[1][0],{text:'重要',ink:'#5948D6',bold:true,mono:true});
assert.equal((svg(stack).match(/<tspan fill="#5948D6" font-weight="750" font-family="[^"]+">重要<\/tspan>/g)||[]).length,2);
assert.match(svg(stack),/<text text-anchor="end"/);
roundTrip(stack);

// Markup is opt-in. A literal bracket and escaped XML stay inert in the SVG.
const escaped=label('\\[literal\\](red) [value\\]](blue) [<script>&](#112233)','rich');
assert.equal(shape(escaped).text,'[literal](red) value] <script>&');
assert.match(svg(escaped),/<tspan fill="#1c4a9a">value\]<\/tspan>/);
assert.match(svg(escaped),/<tspan fill="#112233">&lt;script&gt;&amp;<\/tspan>/);
assert.doesNotMatch(svg(escaped),/<script>/);
roundTrip(escaped);
for(const props of ['','wrap=200','leading=1','rich=false']){
  const src=label('[額](blue)',props);
  assert.equal(shape(src).text,'[額](blue)');
  assert.equal(D.describe(src).nodes[0].text,'[額](blue)');
  roundTrip(src);
}
for(const props of ['wrap=0','wrap=-1','wrap=100001','leading=0.79','leading=4.1','rich=3'])
  assert.throws(()=>D.render(label('例',props)));
for(const style of ['url(javascript:bad)','bold,bold','blue,red','#fff','" onclick="x','__proto__',''])
  assert.throws(()=>D.render('p0: text "ok"\n'+label('[例]('+style+')','rich')),/Line 2:/);
assert.throws(()=>D.render(label('[例](red','rich')));
for(const prop of ['wrap=120','leading=1.2','rich'])assert.throws(()=>D.render('x: box "例" '+prop));
proved('LANG-08');console.log('Paragraphs passed: Japanese breaks, mixed scripts, rich spans, layout, escaping, validation and round trips.');
