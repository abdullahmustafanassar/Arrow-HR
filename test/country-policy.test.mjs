import {test} from 'node:test';
import assert from 'node:assert/strict';
process.env.ARROW_HR_DB=':memory:';
process.env.ARROW_HR_DEMO='1';
const {server}=await import('../server.mjs');
test('country policies are previewed, approved, audit-scoped and non-retroactive',async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const client=()=>{let cookie='';return async(path,data)=>{
  const r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin:base}:{})},body:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;return [r.status,await r.json()];
 }};
 const a=client(), b=client(), e=client(), m=client(), publicClient=client();
 const action=(c,action,data)=>c('/api/action',{module:'settings',action,data});
 const preview=(c,country='EG',mode='defaults')=>action(c,'preview-policy',{country,mode});
 const apply=(c,p,country='EG',mode='defaults')=>action(c,'activate-policy',{token:p.token,country,mode,confirm:true});
 try{
  for(const [c,email] of [[a,'demo@arrowhr.example'],[e,'employee@arrowhr.example'],[m,'manager@arrowhr.example']])assert.equal((await c('/api/login',{email,password:'ArrowHR-Demo!2026'}))[0],200);
  assert.equal((await b('/api/trial',{name:'Another HR Admin',company:'Fictional Other',email:'country-policy@example.test',password:'OnlySynthetic123!'}))[0],201);
  assert.equal((await preview(publicClient))[0],401);
  assert.equal((await preview(e))[0],403);assert.equal((await preview(m))[0],403);
  assert.equal((await preview(a,'US'))[0],422);
  assert.equal((await action(a,'update',{timezone:'America/New_York',currency:'USD',leaveDays:42}))[0],200);
  const before=(await a('/api/state'))[1], [ok,p]=await preview(a);
  assert.equal(ok,200);assert.equal(p.pack.version,'EG-office-1');assert.equal(p.pack.statutory,false);
  assert.deepEqual(p.changes.map(x=>x.field).sort(),['currency','timezone']);
  assert.equal((await a('/api/state'))[1].workspace.settings.currency,'USD');
  assert.equal((await apply(b,p))[0],409);
  assert.equal((await apply(m,p))[0],403);
  assert.equal((await action(a,'activate-policy',{token:p.token,country:'EG',mode:'defaults'}))[0],409);
  await action(a,'update',{leaveDays:41});assert.equal((await apply(a,p))[0],409);
  const [s,applied]=await apply(a,(await preview(a))[1]);
  assert.equal(s,200);assert.equal(applied.settings.currency,'EGP');assert.equal(applied.settings.timezone,'Africa/Cairo');assert.equal(applied.settings.leaveDays,41);
  assert.equal(applied.countryPolicy.active.country,'EG');assert.match(applied.countryPolicy.active.effectiveAt,/T.*Z$/);assert.equal(applied.countryPolicy.active.actor,applied.user.id);
  assert.ok(applied.records.audit.some(r=>r.title==='activate-policy'&&r.data.target===String(applied.countryPolicy.active.revision)));
  assert.deepEqual(applied.records.attendance,before.records.attendance);
  assert.deepEqual(applied.records.payroll,before.records.payroll);
  assert.deepEqual(applied.records.leave,before.records.leave);
  assert.equal((await b('/api/state'))[1].countryPolicy.active.country,'custom');
  assert.equal((await e('/api/state'))[1].countryPolicy,undefined);
  const leave=(await e('/api/action',{module:'leave',action:'create',data:{title:'Before override',start:'2030-04-07',end:'2030-04-09'}}))[1].records.leave.find(r=>r.title==='Before override');
  await action(a,'update',{leaveDays:0});
  assert.equal((await m('/api/action',{module:'leave',action:'approve',data:{id:leave.id}}))[0],200);
  const [,custom]=await preview(a,'custom','preserve');
  assert.deepEqual(custom.changes,[]);
  assert.equal((await apply(a,custom,'custom','preserve'))[1].countryPolicy.active.country,'custom');
  assert.equal((await apply(a,custom,'custom','preserve'))[0],409);
 } finally { await new Promise(resolve=>server.close(resolve)); }
});
