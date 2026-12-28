// A registry belongs to an engine instance. Registration is atomic and additive.
// JSON recipes describe ordered groups. Only host code can supply compiler functions.
const layoutTypes=['row','stack','grid','network','zone','radial','orbit','wrap','cluster','overlay'];
const {fail,isStr,isPair,isID}=Core;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const pair=a=>isPair(a,Number.isFinite);
const isObject=o=>o!==null && typeof o==='object'&&!Array.isArray(o);
const reserved=new Set(['table','tr','head','master','use',...layoutTypes,...Core.types,'code',...Object.keys(annotationSpec),'tier','cell','set','intersection','stage','layer','detail',
  'figure','slide','rel','group','constructor','prototype','__proto__',...Object.getOwnPropertyNames(Object.prototype)]);
const kit=Object.freeze({textInfo,maxOf,sum,assetOK:Core.assetOK,isStr:Core.isStr,inkOn:Core.inkOn});
function install(state,input){
  const error=message=>{throw new TypeError('Orbfin extension: '+message)};
  function keys(o,list){
    if(!isObject(o))error('expected an object');
    for(const k of Object.keys(o))if(!list.includes(k))error('unexpected field '+k);
  }
  keys(input,['api','name','version','concepts']);
  const {api,name,version,concepts}=input;
  if(api!==1)error('unsupported API. Expected api 1.');
  if(typeof name!=='string'||!/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(name))error('invalid package name');
  if(typeof version!=='string'||!/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/.test(version))error('expected version x.y.z');
  if(state.packages.some(p=>p.name===name))error('package already registered: '+name);
  if(!isObject(concepts)||!Object.keys(concepts).length||Object.keys(concepts).length>64)error('expected 1 to 64 concepts');
  const registry=new Map(state.registry), names=[];
  for(const [type,incoming] of Object.entries(concepts)){
    if(!isID(type)||type.length>64||type.includes('__')||reserved.has(type)||registry.has(type))error('reserved or duplicate concept '+type);
    if(!isObject(incoming))error(type+' needs a rule');
    const spec={...incoming};
    const compiler=own(spec,'measure')||own(spec,'compose');
    keys(spec,['min','max',...(compiler?['measure','compose','metadata','options']:['layout','relation','connect','cols','equal','alignRows','gap'])]);
    const min=spec.min??1,max=spec.max??500;
    if(![min,max].every(Number.isInteger)||min<1||min>max||max>500)error(type+' needs 1 <= min <= max <= 500');
    if(compiler){
      if(typeof spec.measure!=='function'||typeof spec.compose!=='function'||(own(spec,'metadata')&&typeof spec.metadata!=='function'))
        error(type+' requires host-provided functions');
      const opts=spec.options??[];
      if(!Array.isArray(opts)||opts.some(v=>!['xLabel','yLabel','gap','font','direction','cols'].includes(v)))error(type+' unsupported options');
      spec.options=Object.freeze(opts.slice());
    }else{
      if(!['row','stack','grid'].includes(spec.layout))error(type+' needs layout row, stack or grid');
      if(own(spec,'relation')&&!Core.predicates.includes(spec.relation))error('unknown relation '+spec.relation);
      if(own(spec,'connect')&&!['->','<->','--'].includes(spec.connect))error('invalid connector');
      if(own(spec,'cols')&&(spec.layout!=='grid'||!Number.isInteger(spec.cols)||spec.cols<1||spec.cols>500))error('cols requires a grid');
      if(own(spec,'gap')&&(!Number.isFinite(spec.gap)||spec.gap<0||spec.gap>10000))error('invalid gap');
      for(const key of ['equal','alignRows'])if(own(spec,key)&&(spec.layout!=='row'||typeof spec[key]!=='boolean'))error(key+' requires a row and a boolean');
    }
    registry.set(type,Object.freeze({...spec,name,version,min,max,compiler}));
    names.push(type);
  }
  const record=Object.freeze({name,version,api,concepts:Object.freeze(names)});
  return createEngine({registry,packages:Object.freeze([...state.packages,record])});
}
