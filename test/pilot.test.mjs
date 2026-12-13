import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('local HR trial: signed-in state, workspace boundary, record write and logout', async()=>{
  const lease=createServer(); lease.listen(0,'127.0.0.1'); await once(lease,'listening');
  const port=lease.address().port;await new Promise(r=>lease.close(r));
  const origin='http://127.0.0.1:'+port, tmp=await mkdtemp(join(tmpdir(),'arrow-hr-test-'));
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',ARROW_HR_HOST:'127.0.0.1',ARROW_HR_ORIGIN:origin,ARROW_HR_DEMO:'1',ARROW_HR_DB:join(tmp,'isolated.sqlite')},stdio:'pipe'});
  let errors='';child.stderr.setEncoding('utf8').on('data',s=>errors+=s);
  const client=()=>{const cookies=new Map();return async(path,data)=>{
    const res=await fetch(origin+path,{method:data===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',cookie:[...cookies.values()].join('; ')},...(data===undefined?{}:{body:JSON.stringify(data)})});
    for(const line of res.headers.getSetCookie()){const first=line.split(';')[0];cookies.set(first.split('=')[0],first)}
    const type=res.headers.get('content-type')||'';
    return {status:res.status,payload:type.includes('json')?await res.json():await res.text(),headers:res.headers};
  }};
  try{
    for(let i=0;;i++){try{await fetch(origin+'/');break}catch{if(i>=120)throw new Error(errors||'Server did not start');await new Promise(r=>setTimeout(r,25))}}
    const anonymous=client();
    assert.equal((await anonymous('/api/state')).status,401);
    assert.match((await anonymous('/')).payload,/Arrow HR/);
    assert.match((await anonymous('/portal/')).headers.get('x-robots-tag')||'',/noindex/);
    const a=client(),b=client();
    for(const [f,s] of [[a,'alpha'],[b,'beta']]){
      const made=await f('/api/trial',{company:'Synthetic '+s,name:'Example Owner',email:s+'@example.invalid',password:'Test-integration-2026!'});
      assert.ok([200,201].includes(made.status),JSON.stringify(made));
      const state=await f('/api/state');assert.equal(state.payload.workspace.name,'Synthetic '+s);
      assert.equal(state.payload.user.role,'admin');
      assert.ok(new Date(state.payload.workspace.trialEnds)>new Date());
    }
    const r=await a('/api/action',{module:'employees',action:'create',data:{title:'Synthetic A Employee',department:'Operations'}});
    assert.ok([200,201].includes(r.status),JSON.stringify(r));
    const record=(await a('/api/state')).payload.records.employees.find(e=>e.title==='Synthetic A Employee');
    assert.ok(record);
    assert.equal((await b('/api/state')).payload.records.employees.some(e=>e.id===record.id),false);
    assert.equal((await b('/api/action',{module:'employees',action:'update',data:{id:record.id,title:'Cross tenant attempt'}})).status,404);
    const pay=await a('/api/action',{module:'payroll',action:'calculate',data:{title:'Example draft',period:'2026-12',base:1050.73,allowances:36.33,deductions:10.03,employeeId:record.id,currency:'EGP'}});
    assert.ok([200,201].includes(pay.status),JSON.stringify(pay));
    assert.equal((await a('/api/state')).payload.records.payroll.length,1);
    await a('/api/logout',{});
    assert.equal((await a('/api/state')).status,401);
  }finally{const done=once(child,'exit');child.kill();await done;await rm(tmp,{recursive:true,force:true})}
});
