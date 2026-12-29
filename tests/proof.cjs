// A test calls proved('NOTE-07') right after the checks of that requirement.
// tests/verify.cjs collects the calls and compares them with requirements/requirements.json.
'use strict';
const fs=require('node:fs');
module.exports=(...ids)=>{if(process.env.ORBFIN_PROOFS)fs.appendFileSync(process.env.ORBFIN_PROOFS,ids.join('\n')+'\n')};
