// Read and write the ZIP container of a .pptx with what browsers already have.
const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n});
const crc32=b=>{let c=~0;for(const v of b)c=table[(c^v)&255]^c>>>8;return ~c>>>0};
const pipe=async(bytes,stream)=>new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export const text=b=>new TextDecoder().decode(b);
export const bytes=s=>new TextEncoder().encode(s);
export const fromBase64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export function toBase64(b){let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}

/** The files of an archive: a Map from path to bytes. */
export async function unzip(data) {
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength),files=new Map();
  let end=data.length-22;
  while(end>=0&&v.getUint32(end,true)!==0x06054b50)end--;
  if(end<0)throw new Error('Not a ZIP file.');
  let at=v.getUint32(end+16,true);
  for(let n=v.getUint16(end+10,true);n--;){
    if(v.getUint32(at,true)!==0x02014b50)throw new Error('Damaged ZIP file.');
    const method=v.getUint16(at+10,true),size=v.getUint32(at+20,true),name=v.getUint16(at+28,true),local=v.getUint32(at+42,true);
    const path=text(data.subarray(at+46,at+46+name)),from=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true),body=data.subarray(from,from+size);
    if(!path.endsWith('/')){
      if(method!==0&&method!==8)throw new Error('Unknown compression in '+path);
      files.set(path,method?await pipe(body,new DecompressionStream('deflate-raw')):body.slice());
    }
    at+=46+name+v.getUint16(at+30,true)+v.getUint16(at+32,true);
  }
  return files;
}
// Little-endian fields: [bytes, value] pairs.
function record(...fields) {
  const b=new Uint8Array(fields.reduce((n,[size])=>n+size,0)),v=new DataView(b.buffer);let at=0;
  for(const [size,value] of fields){size===2?v.setUint16(at,value,true):v.setUint32(at,value,true);at+=size}
  return b;
}
export async function zip(files) {
  const parts=[],index=[];let offset=0;
  for(const [path,body] of files){
    const name=bytes(path),stored=/\.(?:png|jpe?g)$/i.test(path),packed=stored?body:await pipe(body,new CompressionStream('deflate-raw'));
    // Version, UTF-8 names, method, time, date, checksum, sizes, name, extra.
    const common=[[2,20],[2,0x800],[2,stored?0:8],[2,0],[2,33],[4,crc32(body)],[4,packed.length],[4,body.length],[2,name.length],[2,0]];
    const head=record([4,0x04034b50],...common);
    parts.push(head,name,packed);
    index.push(record([4,0x02014b50],[2,20],...common,[2,0],[2,0],[2,0],[4,0],[4,offset]),name);
    offset+=head.length+name.length+packed.length;
  }
  const size=index.reduce((n,b)=>n+b.length,0);
  return new Uint8Array(await new Blob([...parts,...index,record([4,0x06054b50],[2,0],[2,0],[2,files.size],[2,files.size],[4,size],[4,offset],[2,0])]).arrayBuffer());
}
