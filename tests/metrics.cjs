// The weekly numbers: one closed source loses nothing else, and a second run
// of the same day adds no second row. No network.
'use strict';
const proved=require('./proof.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {main,merge}=require('../.github/metrics.cjs');
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbfin-metrics-')),file=path.join(dir,'m.csv'),was={fetch:globalThis.fetch,token:process.env.METRICS_TOKEN,log:console.log};
  let stars=3,closed='marketplace';const asked=[];
  globalThis.fetch=async url=>{
    asked.push(url);const u=new URL(url),answer=d=>({ok:true,json:async()=>d});
    if(u.host.startsWith(closed))return {ok:false,status:503};
    if(u.host==='api.npmjs.org')return answer({downloads:12});
    if(u.host.startsWith('marketplace'))return answer({results:[{extensions:[{statistics:[{statisticName:'install',value:7},{statisticName:'trendingdaily',value:1}]}]}]});
    if(/search/.test(u.pathname))return answer({total_count:2});
    if(/issues/.test(u.pathname))return answer([{user:{login:'someone',type:'User'}},{user:{login:'whitebob5422-netizen',type:'User'}},{user:{login:'a[bot]',type:'Bot'}}]);
    if(/referrers/.test(u.pathname))return answer([{referrer:'a,"b"',uniques:4}]);
    if(/traffic/.test(u.pathname)){const k=u.pathname.split('/').pop();return answer({[k]:[{timestamp:'2027-01-03T00:00:00Z',count:5,uniques:2},{timestamp:'2027-01-04T00:00:00Z',count:1,uniques:1}]})}
    return answer({stargazers_count:stars,forks_count:1});
  };
  console.log=()=>{};
  try{
    delete process.env.METRICS_TOKEN;await main(file,'2027-01-04');
    let s=fs.readFileSync(file,'utf8');
    assert.match(s,/^date,source,metric,value\n/);assert.match(s,/2027-01-04,npm,downloads_last_week,12\n/);assert.match(s,/issues_and_prs_by_others,1\n/);
    assert(!/vscode|traffic/.test(s)&&!asked.some(u=>/traffic/.test(u)));
    process.env.METRICS_TOKEN='x';closed='none';stars=9;await main(file,'2027-01-04');s=fs.readFileSync(file,'utf8');
    assert.match(s,/vscode,install,7\n/);assert(!/trending/.test(s));assert.equal(s.match(/,stars,/g).length,1);assert.match(s,/stars,9\n/);
    assert.match(s,/2027-01-03,github_traffic,views_unique,2\n/);assert(!/2027-01-04,github_traffic,views/.test(s));
    assert.match(s,/"visitors_from a,""b""",4\n/);assert.equal(merge(s,[]),s);
  }finally{console.log=was.log;globalThis.fetch=was.fetch;if(was.token===undefined)delete process.env.METRICS_TOKEN;else process.env.METRICS_TOKEN=was.token;fs.rmSync(dir,{recursive:true,force:true})}
  proved('SITE-04');console.log('Metrics: ok');
})().catch(e=>{console.error(e);process.exit(1)});
