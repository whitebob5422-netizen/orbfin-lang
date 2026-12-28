// Read the images that a figure names from a folder. For Node, Electron and
// editor extensions.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {assetNames}=require('../dist/orbfin-embed.cjs');
const maxBytes=13_000_000,maxCached=64;
const cache=new Map();

// Displayed size and media type, or null for anything but PNG, JPEG and WebP.
function inspect(b) {
  if(b.length>24&&b.readUInt32BE(0)===0x89504e47)return {type:'png',w:b.readUInt32BE(16),h:b.readUInt32BE(20)};
  if(b.length>30&&b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP'){
    const kind=b.toString('latin1',12,16);
    if(kind==='VP8X')return {type:'webp',w:1+b.readUIntLE(24,3),h:1+b.readUIntLE(27,3)};
    if(kind==='VP8L'){const v=b.readUInt32LE(21);return {type:'webp',w:1+(v&0x3fff),h:1+(v>>>14&0x3fff)}}
    if(kind==='VP8 ')return {type:'webp',w:b.readUInt16LE(26)&0x3fff,h:b.readUInt16LE(28)&0x3fff};
    return null;
  }
  if(b.length<4||b.readUInt16BE(0)!==0xffd8)return null;
  let turned=false;
  for(let p=2;p+9<b.length&&b[p]===0xff;){
    const mark=b[p+1];
    if(mark===0xff){p++;continue}
    const length=b.readUInt16BE(p+2);
    if(mark===0xe1&&b.toString('latin1',p+4,p+10)==='Exif\0\0')turned=orientation(b.subarray(p+10,p+2+length))>=5;
    if(mark>=0xc0&&mark<=0xcf&&![0xc4,0xc8,0xcc].includes(mark)){
      const h=b.readUInt16BE(p+5),w=b.readUInt16BE(p+7);
      return {type:'jpeg',...(turned?{w:h,h:w}:{w,h})};
    }
    p+=2+length;
  }
  return null;
}
// Phones store a portrait photograph sideways and note the turn in EXIF.
function orientation(b) {
  if(b.length<8)return 1;
  const le=b.toString('latin1',0,2)==='II',u16=p=>le?b.readUInt16LE(p):b.readUInt16BE(p),u32=p=>le?b.readUInt32LE(p):b.readUInt32BE(p);
  const at=u32(4);
  if(at+2>b.length)return 1;
  for(let i=0,p=at+2;i<u16(at)&&p+12<=b.length;i++,p+=12)if(u16(p)===0x112)return u16(p+8);
  return 1;
}
function read(file) {
  const stat=fs.statSync(file),old=cache.get(file);
  if(old&&old.time===stat.mtimeMs&&old.size===stat.size)return old.asset;
  if(!stat.isFile())throw new Error('not a file');
  if(stat.size>maxBytes)throw new Error('larger than 13 MB');
  const bytes=fs.readFileSync(file),info=inspect(bytes);
  if(!info?.w||!info.h)throw new Error('not a PNG, JPEG or WebP image');
  const asset={url:'data:image/'+info.type+';base64,'+bytes.toString('base64'),w:info.w,h:info.h};
  cache.delete(file);cache.set(file,{time:stat.mtimeMs,size:stat.size,asset});
  if(cache.size>maxCached)cache.delete(cache.keys().next().value);
  return asset;
}
// src="photos/part.jpg" is read relative to dir. Nothing outside root is read,
// also not through a symbolic link. root is dir unless the host widens it.
function loadAssets(source,{dir,root=dir,language='orbfin',engine}={}) {
  if(!dir)throw new TypeError('Pass the folder of the document as dir.');
  const assets={},problems=[],top=fs.realpathSync(root);
  for(const name of assetNames(source,language,engine)){
    try{
      if(/^[a-z][a-z\d+.-]+:/i.test(name))throw new Error('only files in the folder are read');
      const file=fs.realpathSync(path.resolve(dir,name)),from=path.relative(top,file);
      if(from===''||from===".."||from.startsWith('..'+path.sep)||path.isAbsolute(from))throw new Error('outside the permitted folder');
      assets[name]=read(file);
    }catch(e){problems.push({code:'missing-asset',name,message:name+': '+(e.code==='ENOENT'?'file not found':e.message)})}
  }
  return {assets,problems};
}
module.exports={loadAssets};
