// Serve site/ on https://localhost:3000 with a certificate that this computer
// trusts. The first start asks for permission to install it.
'use strict';
const fs=require('node:fs'),https=require('node:https'),path=require('node:path');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.xml':'application/xml'};
require('office-addin-dev-certs').getHttpsServerOptions().then(options=>https.createServer(options,(q,r)=>{
  const name=path.basename(new URL(q.url,'https://localhost').pathname)||'index.html',file=path.join(__dirname,'site',name);
  if(!fs.existsSync(file)||!types[path.extname(file)])return r.writeHead(404).end();
  r.writeHead(200,{'Content-Type':types[path.extname(file)]+'; charset=utf-8','Cache-Control':'no-store'});fs.createReadStream(file).pipe(r);
}).listen(3000,'localhost',()=>console.log('https://localhost:3000/manifest.xml'))).catch(e=>{console.error(e);process.exitCode=1});
