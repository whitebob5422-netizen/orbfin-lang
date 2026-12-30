// Add the public numbers of the project to a CSV file: date,source,metric,value.
//   node .github/metrics.cjs FILE
// Orbfin itself counts nothing. These come from the places that distribute it.
// GH_TOKEN reads the repository. METRICS_TOKEN (Administration: read) adds the
// visits, which GitHub forgets after 14 days.
'use strict';
const fs=require('node:fs');
const repo=process.env.GITHUB_REPOSITORY??'whitebob5422-netizen/orbfin-lang',owner=repo.split('/')[0];
async function get(url,options={}) {
  const r=await fetch(url,{...options,signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error(new URL(url).host+' answered '+r.status);
  return r.json();
}
const github=(path,token)=>get('https://api.github.com/'+path,{headers:{accept:'application/vnd.github+json',...(token?{authorization:'Bearer '+token}:{})}});
const sources=today=>({
  async npm(){return [[today,'downloads_last_week',(await get('https://api.npmjs.org/downloads/point/last-week/orbfin')).downloads]]},
  async vscode(){
    const d=await get('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery',{method:'POST',
      headers:{'content-type':'application/json',accept:'application/json;api-version=3.0-preview.1'},
      body:JSON.stringify({filters:[{criteria:[{filterType:7,value:'orbfin.orbfin'}]}],flags:256})});
    return d.results[0].extensions[0].statistics.filter(s=>/^(install|updateCount|averagerating|ratingcount)$/.test(s.statisticName)).map(s=>[today,s.statisticName,s.value]);
  },
  async github(){
    const token=process.env.GH_TOKEN,r=await github('repos/'+repo,token);let outside=0;
    for(let page=1;;page++){
      const list=await github(`repos/${repo}/issues?state=all&per_page=100&page=${page}`,token);
      outside+=list.filter(i=>i.user.login!==owner&&i.user.type!=='Bot').length;
      if(list.length<100)break;
    }
    return [[today,'stars',r.stargazers_count],[today,'forks',r.forks_count],[today,'issues_and_prs_by_others',outside]];
  },
  async github_use(){
    const d=await github('search/code?q='+encodeURIComponent(`"%% orbfin" -user:${owner}`),process.env.GH_TOKEN);
    return [[today,'public_files_with_annotations',d.total_count]];
  },
  async github_traffic(){
    const token=process.env.METRICS_TOKEN;
    if(!token){console.log('github_traffic: skipped, METRICS_TOKEN is not set.');return []}
    const [views,clones,from]=await Promise.all(['views','clones','popular/referrers'].map(p=>github(`repos/${repo}/traffic/${p}`,token)));
    // Today is not over yet.
    const days=(list,name)=>list.filter(d=>d.timestamp.slice(0,10)<today).flatMap(d=>[[d.timestamp.slice(0,10),name,d.count],[d.timestamp.slice(0,10),name+'_unique',d.uniques]]);
    return [...days(views.views,'views'),...days(clones.clones,'clones'),...from.map(r=>[today,'visitors_from '+r.referrer,r.uniques])];
  }
});
const cell=v=>/[",\r\n]/.test(v)?'"'+String(v).replace(/"/g,'""')+'"':String(v);
// The same day, source and metric is written once. The newest value stays.
function merge(old,rows) {
  const lines=new Map(old.split('\n').slice(1).filter(Boolean).map(l=>[l.slice(0,l.lastIndexOf(',')),l]));
  for(const r of rows){const key=r.slice(0,3).map(cell).join(',');lines.set(key,key+','+cell(r[3]))}
  return 'date,source,metric,value\n'+[...lines.keys()].sort().map(k=>lines.get(k)+'\n').join('');
}
async function main(file,today=new Date().toISOString().slice(0,10)) {
  const rows=[];let failed=0;
  // One closed door must not lose the other numbers.
  for(const [name,read] of Object.entries(sources(today)))try{
    for(const [date,metric,value] of await read()){if(!Number.isFinite(value))throw Error(metric+' is not a number');rows.push([date,name,metric,value])}
  }catch(e){failed++;console.log(`::warning::${name}: ${e.message}`)}
  fs.writeFileSync(file,merge(fs.existsSync(file)?fs.readFileSync(file,'utf8'):'',rows));
  console.log(rows.length+' numbers, '+failed+' sources failed.');
  if(!rows.length)process.exitCode=1;
}
module.exports={main,merge};
if(require.main===module){
  if(!process.argv[2]){console.error('Usage: node .github/metrics.cjs FILE');process.exit(2)}
  main(process.argv[2]);
}
