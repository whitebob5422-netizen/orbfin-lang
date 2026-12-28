'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const load=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const Orbfin=require('orbfin').use(require('orbfin/factory.json'));
const GuiSource=vm.runInNewContext(load('src/gui-source.js')+'\nGuiSource');
const read=s=>GuiSource.read(Orbfin,s);
const assets=require('../examples/assets.json');

// A visual label edit should change exactly one literal. Preserve the ID, the
// comparison, the other label, and authored annotations after pack reload.
const start='\uFEFF// 比較\r\nmethods: compare {\r\n  manual: box "目視検査"  color=mint // 目視検査\r\n  auto: box "画像検査"\r\n} // end\r\n';
const model=read(start), title='拡大鏡による目視検査';
assert.equal(model.nodes.get('manual').parent,'methods');
assert.deepEqual([...model.nodes.get('auto').siblings],['manual','auto']);
assert.equal(model.nodes.get('methods').end,5);
const changed=model.patch('manual',{text:title});
assert.equal(changed.source,start.replace('"目視検査"',JSON.stringify(title)));
assert.equal(changed.id,'manual');
const pack=JSON.parse(JSON.stringify({format:'orbfinpack',version:1,source:changed.source}));
const result=Orbfin.describe(pack.source);
assert.deepEqual(result.relations,Orbfin.describe(start).relations);
assert.ok(result.relations.some(r=>r.from==='manual'&&r.to==='auto'&&r.kind==='compares'));
assert.equal(read(pack.source).nodes.get('manual').node.text,title);
assert.ok(Orbfin.render(pack.source).includes(title));
assert.equal(model.nodes.get('manual').node.text,'目視検査');

const special='// "a" {\\n} <->\n  color=blue 🚀';
const values='a : box "test"  color = blue  // color=red\n  alt="keep // color=mint" bold\n  size = [ 102 , 98 ]   // size\nb: box';
const changes=read(values).patch('a',{text:special,color:'red',bold:null,size:[200,90],solid:true}).source;
assert.equal(changes,'a : box '+JSON.stringify(special)+'  color = red solid  // color=red\n  alt="keep // color=mint"\n  size = [200,90]   // size\nb: box');
assert.equal(read(changes).nodes.get('a').node.text,special);
assert.equal(read(changes).nodes.get('a').end,3);
assert.equal(read(values).patch('a',{text:null}).source,values.replace(' "test"',''));
assert.equal(read(values).patch('b',{text:'',type:'diamond'}).source,values.replace('b: box','b: diamond ""'));
const braces='unit: zone "x" { // end\n  a: box "}"\n}';
assert.equal(read(braces).patch('unit',{color:'red'}).source,braces.replace(' {',' color=red {'));
const continued='n: box "test"\n  color=red // remember\n  size=100 bold // flag\n  font=19';
const cleared=read(continued).patch('n',{color:null,size:null}).source;
assert.ok(cleared.includes('// remember'));
assert.equal(read(cleared).nodes.get('n').node.bold,true);
assert.equal(read(cleared).nodes.get('n').node.font,19);
assert.equal(read('a: box color=red').patch('a',{color:null}).source,'a: box');
assert.equal(read('a:box"Hi"bold').patch('a',{text:'OK'}).source,'a:box"OK"bold');
assert.equal(read('a:box"Hi"bold').patch('a',{text:null}).source,'a:box bold');
assert.throws(()=>read(values).patch('b',{color:'red\nc:box'}));

const group='top: row weights=[1,2,3] {\n  first: stack {\n    a: box "A"\n  } // close\n  second: box "B" // caption\n    color=blue\n  last: text "C"\n}\n';
const layout=read(group);
assert.equal(layout.nodes.get('first').end,4);
assert.equal(layout.nodes.get('second').end,6);
assert.throws(()=>layout.move('a','last','before'));
assert.throws(()=>layout.remove('a'));
const moved=layout.move('first','last','after');
assert.equal(moved.source,'top: row weights=[2,3,1] {\n  second: box "B" // caption\n    color=blue\n  last: text "C"\n  first: stack {\n    a: box "A"\n  } // close\n}\n');
assert.equal(read(moved.source).move('first','second','before').source,group);
assert.equal(layout.move('first','second','before').source,group);
const plus=layout.add('second','box');
assert.equal(plus.id,'box1');
assert.equal(read(plus.source).nodes.get(plus.id).parent,'top');
assert.deepEqual(read(plus.source).nodes.get('top').node.weights,[1,2,1,3]);
assert.equal(read(plus.source).remove(plus.id).source,group);
assert.ok(Orbfin.render(plus.source).includes('data-node="box1"'));
assert.equal(read('').add(null,'box').source,'box1: box "図形"');
assert.equal(read('box1: box').add(null,'box').id,'box2');
assert.equal(read('a: box').remove('a').source,'');
assert.equal(read('a: box\n').add(null,'text').source,'a: box\ntext1: text "テキスト"\n');
assert.throws(()=>layout.add('last','notAShape'));

const base='a: box "A"\nb: box "B"\nc: box "C"\n';
const arrow=read(base).connect('a','b');
assert.equal(arrow.edge,0);
assert.equal(arrow.source,base+'a -> b\n');
assert.throws(()=>read(base).connect('a','a'));
assert.throws(()=>read(base).connect('a','missing'));
assert.throws(()=>read(arrow.source).connect('a','b'));
assert.throws(()=>read(arrow.source).remove('b'));
assert.throws(()=>read(base+'rel a requires c').remove('a'));
assert.throws(()=>read(base+'d: circle at=c.ne').remove('c'));
const connected=read(base+'a->b "image" // test\n  color=blue\n');
const next=connected.patchEdge(0,{kind:'<->',toNode:'c',text:'画像',dashed:true,color:'red'});
assert.equal(next.source,base+'a<->c "画像" dashed // test\n  color=red\n');
assert.equal(read(next.source).removeEdge(0).source,base);
assert.equal(read(next.source).patchEdge(0,{text:null}).source,next.source.replace(' "画像"',''));
assert.throws(()=>connected.patchEdge(0,{kind:'--\n'}));
assert.throws(()=>connected.patchEdge(0,{toNode:'invalid'}));
assert.throws(()=>read('not code'));

// Keep every original declaration in all image examples editable, including
// custom layouts, zone headers, concept-specific children, and photo captions.
for(const s of Orbfin.pages(load('examples/images.orbfin'))){
  const g=read(s);
  for(const [id,{node,line}] of g.nodes){
    assert.ok(s.split('\n')[line-1].trimStart().startsWith(id+':'));
    assert.equal(g.patch(id,{}).source,s);
    if(node.text){
      const renamed=g.patch(id,{text:'検証'}).source;
      assert.equal(read(renamed).nodes.get(id).node.text,'検証');
      assert.ok(Orbfin.render(renamed,assets).startsWith('<svg'));
    }
  }
  for(const i of g.edges.keys())assert.equal(g.patchEdge(i,{}).source,s);
}
console.log('GUI source edits passed for labels, continuations, properties, block ordering, connections and 12 examples.');
