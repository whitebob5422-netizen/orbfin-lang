// An example of a trusted host extension. Plain .orbfin files and .orbfinpack.json
// files cannot supply functions. Require this module from the embedding app.
'use strict';
module.exports = {
  api: 1, name: 'training', version: '1.0.0',
  concepts: {
    staircase: {
      min: 2, max: 6,
      measure(node, assets, kit) {
        const widths=node.children.map(child=>{
          if(child.type!=='step'||!kit.isStr(child.text)||!child.text.trim()||child.text.includes('\n')||
             Object.keys(child).some(k=>!['id','type','text'].includes(k)))throw Error('Expected step with one short caption.');
          return kit.textInfo(child.text,18).w+40;
        });
        return {w:Math.max(144,...widths)*widths.length,h:72+(widths.length-1)*40};
      },
      compose(node, frame, assets, kit) {
        const size=this.measure(node,assets,kit),n=node.children.length;
        if(frame.w<size.w||frame.h<size.h)throw Error('Increase the space for staircase.');
        const unit=frame.w/n, bottom=frame.y+size.h/2, relations=[], nodes=[];
        node.children.forEach(({id,text},i)=>{
          const h=72+40*i;
          nodes.push({id,type:'box',text,at:[frame.x-frame.w/2+unit*(i+.5),bottom-h/2],
            size:[unit-8,h],bold:true,radius:9,color:['blue','mint','navy'][i%3],solid:i===n-1});
          if(i)relations.push({from:node.children[i-1].id,kind:'movesTo',to:id});
        });
        return {nodes,relations};
      },
      metadata(){return {order:'ascending'};}
    }
  }
};
