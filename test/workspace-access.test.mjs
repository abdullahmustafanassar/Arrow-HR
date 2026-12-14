import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

test('workspace specialist access is explicit, read-only, revocable and isolated across 24 organisations',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON;');
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const {api,json}=createCore({db,transaction:tx,DEMO:true});
 const server=createServer(async(req,res)=>{
  try{await api(req,res,new URL(req.url,'http://localhost').pathname);}
  catch(e){json(res,e.status||500,{error:e.status?e.message:'Unable to process the request.'});}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const client=()=>{let cookie='';return async(path,data)=>{
  const r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin:base}:{})},body:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;return [r.status,await r.json()];
 }};
 const a=client(),e=client(),b=client(),anon=client();
 const login=(c,email)=>c('/api/login',{email,password:'ArrowHR-Demo!2026',view:'directory'});
 const act=(c,module,action,data)=>c('/api/action',{module,action,data,view:'directory'});
 const perm=(c,verb,capability,id='demo-employee',confirm=true)=>act(c,'workspace-access',verb,{id,capability,confirm});
 const get=(c,kind,query='')=>c('/api/'+kind+query);
 try{
  for(const [c,email] of [[a,'demo@arrowhr.example'],[e,'employee@arrowhr.example']])assert.equal((await login(c,email))[0],200);
  assert.equal((await b('/api/trial',{name:'Separate Admin',company:'Separate Organisation',email:'org23@example.test',password:'FictionalClient!2026'}))[0],201);
  const tenant=(await b('/api/session'))[1].workspace.id;
  const st='2026-12-14T10:15:00Z';
  const work=db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?)'),account=db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)');
  const emp=db.prepare("INSERT INTO records VALUES(?,'employees','E003',?,'active','{}',?,?,?)");
  const pay=db.prepare("INSERT INTO records VALUES(?,'payroll',?,?,?,?,?,?,?)");
  const log=db.prepare("INSERT INTO audit VALUES(?,?,?,?,?,?,?)");
  const cfg=db.prepare("SELECT settings FROM workspaces WHERE id='demo'").get().settings;
  const template=db.prepare("SELECT password FROM users WHERE id='demo-admin'").get().password;
  tx(()=>{
   for(let i=1;i<=22;i++){
    const tenant='org'+i,id='admin'+i;
    work.run(tenant,'Fictional Organisation '+i,cfg,'2099-01-01','trial');
    account.run(id,tenant,'admin'+i+'@example.test','Test Admin '+i,'admin',template,'E003');
    emp.run(tenant,'Test employee '+i,id,st,st);
    pay.run(tenant,'shared-id','Estimate '+i,'locked',JSON.stringify({base:i,period:'2026-12',net:i,currency:'EGP'}),id,st,st);
    log.run(tenant,'audit-'+i,id,'users','set-role:employee',id,st);
   }
   pay.run(tenant,'shared-id','Separate estimate','locked','{"net":2300}','separate',st,st);
   for(let i=0;i<31;i++)pay.run('demo','locked-'+String(i).padStart(2,'0'),'Locked fixture '+i,'locked',
     JSON.stringify({net:i,period:'2026-12',currency:'EGP',employeeId:'E003',forbiddenKey:'internal'}),'demo-admin',st,st);
   log.run('demo','confidential-event','demo-admin','relations','close-case','confidential-id',st);
  });
  for(const kind of ['payroll-review','access-audit']){
   assert.equal((await get(anon,kind))[0],401);assert.equal((await get(e,kind))[0],403);
   assert.equal((await perm(e,'grant',kind))[0],403);
   assert.equal((await perm(b,'grant',kind))[0],404);
  }
  assert.equal((await perm(a,'grant','payroll-review','demo-employee',false))[0],409);
  assert.equal((await perm(a,'grant','admin'))[0],400);
  assert.equal((await perm(a,'grant','payroll-review','demo-admin'))[0],409);
  assert.equal((await perm(a,'grant','payroll-review'))[0],200);
  assert.equal((await get(e,'payroll-review'))[0],401);
  const [loginStatus,session]=await login(e,'employee@arrowhr.example');
  assert.equal(loginStatus,200);assert.deepEqual(session.user.capabilities,['payroll-review']);
  const [status,first]=await get(e,'payroll-review','?tenant='+tenant);
  assert.equal(status,200);assert.equal(first.items.length,25);assert.ok(first.nextCursor);
  assert.ok(first.items.every(r=>r.title.startsWith('Locked fixture')&&!r.employeeId&&!r.forbiddenKey));
  const [,second]=await get(e,'payroll-review','?cursor='+first.nextCursor);
  assert.equal(new Set([...first.items,...second.items].map(r=>r.id)).size,31);
  assert.equal((await act(e,'payroll','calculate',{base:10}))[0],403);
  assert.equal((await act(e,'payroll','lock',{id:first.items[0].id}))[0],403);
  assert.equal((await get(e,'users'))[0],403);
  assert.equal((await get(e,'access-audit'))[0],403);
  assert.deepEqual((await get(e,'state'))[1].records.payroll,[]);
  assert.equal((await get(b,'payroll-review','?cursor='+first.nextCursor))[0],400);
  assert.deepEqual((await get(b,'payroll-review'))[1].items.map(r=>r.title),['Separate estimate']);
  const peers=Array.from({length:22},()=>client());
  await Promise.all(peers.map(async(c,i)=>assert.equal((await login(c,'admin'+(i+1)+'@example.test'))[0],200)));
  const mixed=await Promise.all(peers.map((c,i)=>Promise.all([get(c,'payroll-review','?tenant=demo'),get(c,'access-audit','?tenant=demo')])));
  for(const [i,[[pStatus,p],[aStatus,entries]]] of mixed.entries()){
   assert.equal(pStatus,200);assert.equal(aStatus,200);
   assert.deepEqual(p.items.map(r=>r.title),['Estimate '+(i+1)]);
   assert.deepEqual(entries.items.map(r=>r.id),['audit-'+(i+1)]);
  }
  assert.equal((await perm(a,'grant','access-audit'))[0],200);
  assert.equal((await login(e,'employee@arrowhr.example'))[0],200);
  const audit=(await get(e,'access-audit'))[1].items;
  assert.ok(audit.some(r=>r.action==='grant:access-audit'));
  assert.ok(audit.every(r=>r.module!=='relations'&&r.target!=='confidential-id'));
  assert.equal((await perm(a,'revoke','payroll-review'))[0],200);
  assert.equal((await get(e,'payroll-review'))[0],401);
  assert.equal((await login(e,'employee@arrowhr.example'))[0],200);
  assert.equal((await get(e,'payroll-review'))[0],403);
  assert.equal((await get(e,'access-audit'))[0],200);
  assert.equal((await act(a,'users','set-role',{id:'demo-employee',role:'manager'}))[0],200);
  assert.equal((await login(e,'employee@arrowhr.example'))[0],200);
  assert.equal((await get(e,'access-audit'))[0],403);
  assert.equal((await perm(a,'grant','access-audit'))[0],200);
  assert.equal((await act(a,'users','deactivate',{id:'demo-employee'}))[0],200);
  assert.equal((await act(a,'users','reactivate',{id:'demo-employee'}))[0],200);
  assert.equal((await login(e,'employee@arrowhr.example'))[0],200);
  assert.equal((await get(e,'access-audit'))[0],403);
 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
