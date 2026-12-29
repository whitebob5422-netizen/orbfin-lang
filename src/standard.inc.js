// Standard concepts use the same public registration contract as third-party
// extensions. The compiler functions live here, outside the Core bundle.
const libraries=new WeakMap();
function library(kit){
  if(libraries.has(kit))return libraries.get(kit);
  const Core=kit,{textInfo,maxOf,sum}=kit;
  /*@STANDARD_FUNCTIONS@*/
  const methods={conceptMeasure,layoutConcept,photoPlan};
  libraries.set(kit,methods);
  return methods;
}
const concept=(min,max,metadata,options=['font'])=>({
  min,max,options,
  measure:(n,assets,kit)=>library(kit).conceptMeasure(n),
  compose:(n,frame,assets,kit)=>library(kit).layoutConcept(n,frame),
  metadata
});
const ordered=()=>({order:'top to bottom'});
const definitions={
  compare:{layout:'row',equal:true,alignRows:true,min:2,max:2,relation:'compares'},
  venn:concept(3,3,n=>({roles:Object.fromEntries(n.children.map(c=>[c.id,c.type]))})),
  pyramid:concept(2,6,ordered),
  matrix:concept(4,4,n=>({xLabel:n.xLabel,yLabel:n.yLabel,order:'top-left, top-right, bottom-left, bottom-right'}),['font','xLabel','yLabel']),
  annotate:{
    min:2,max:5,options:['gap'],
    measure:(n,assets,kit)=>library(kit).photoPlan(n,assets),
    compose:(n,frame,assets,kit)=>library(kit).photoPlan(n,assets,frame),
    metadata:n=>({image:n.children[0].id,regions:n.children.slice(1).map(c=>({id:c.id,region:c.region??{at:c.at,size:c.size}}))})
  },
  rings:concept(2,6,()=>({order:'outer to inner'})),
  funnel:concept(2,6,ordered)
};
for(const def of Object.values(definitions)){
  if(def.options)Object.freeze(def.options);
  Object.freeze(def);
}
return Object.freeze({api:1,name:'standard',version:'0.10.1',concepts:Object.freeze(definitions)});
