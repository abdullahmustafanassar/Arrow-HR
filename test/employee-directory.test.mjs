import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

test('employee directory paginates past the recent-state cap without disclosing private records',async()=>{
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
 const a=client(),m=client(),e=client(),b=client(),anon=client();
 const read=(c,q={})=>c('/api/employees?'+new URLSearchParams(q));
 try{
  for(const [c,email] of [[a,'demo@arrowhr.example'],[m,'manager@arrowhr.example'],[e,'employee@arrowhr.example']])assert.equal((await c('/api/login',{email,password:'ArrowHR-Demo!2026'}))[0],200);
  assert.equal((await b('/api/trial',{name:'Second Admin',company:'Separate organisation',email:'directory-isolated@example.test',password:'DifferentFictional2026!'}))[0],201);
  assert.equal((await read(anon))[0],401);
  const put=db.prepare("INSERT INTO records (tenant,module,id,title,status,data,owner,created,updated) VALUES ('demo','employees',?,?,?,?,null,'2026-12-14T11:00:00.000Z','2026-12-14T11:00:00.000Z')");
  tx(()=>{
   for(let i=0;i<10000;i++)put.run('fixture-'+String(i).padStart(5,'0'),i%2?'Fixture Worker':'fixture worker',i%10?'active':'inactive',JSON.stringify({
    nameAr:i===9999?'دليل تجريبي خاص':'',email:'fixture-'+i+'@example.test',mobile:'+12025550123',bio:'Confidential sample',access_token:'must-not-leave',
    ...(i===9999?{managerId:'demo-manager'}:{})
   }));
   put.run('fixture-archived','Fixture worker','archived',JSON.stringify({email:'archived@example.test'}));
  });
  let cursor='',seen=[];
  for(let n=0;n<201;n++){
   const [code,p]=await read(a,{q:'Fixture worker',limit:'50',...(cursor?{cursor}:{})});
   assert.equal(code,200);assert.ok(p.items.length<=50);for(const x of p.items){seen.push(x.id);assert.equal(x.data.access_token,undefined);}
   cursor=p.nextCursor;if(!cursor)break;
  }
  assert.equal(seen.length,10000);assert.equal(new Set(seen).size,10000);
  assert.deepEqual(seen,seen.toSorted());
  const [status,first]=await read(a,{q:'Fixture worker',limit:'2'});
  assert.equal(status,200);assert.equal((await read(b,{q:'Fixture worker',cursor:first.nextCursor}))[0],400);
  assert.equal((await read(m,{q:'Fixture worker',cursor:first.nextCursor}))[0],400);
  assert.equal((await read(a,{q:'Different',cursor:first.nextCursor}))[0],400);
  assert.equal((await read(a,{limit:'51'}))[0],400);
  assert.deepEqual((await read(b,{q:'Fixture worker'}))[1].items,[]);
  assert.deepEqual((await read(e,{q:'Fixture worker'}))[1].items,[]);
  const direct=(await read(m,{q:'دليل تجريبي خاص',status:'active'}))[1].items;
  assert.deepEqual(direct.map(r=>r.id),['fixture-09999']);
  assert.equal(direct[0].data.bio,undefined);assert.equal(direct[0].data.mobile,undefined);assert.equal(direct[0].data.accountEmail,undefined);
  assert.deepEqual((await read(a,{q:'%',limit:'10'}))[1].items,[]);
  assert.equal((await read(a,{status:'inactive',limit:'1',q:'Fixture worker'}))[1].items[0].status,'inactive');
  // Mixed role/request fan-out, isolated process only; not a production SLA.
  const mixed=await Promise.all(Array.from({length:24},(_,i)=>i%3===0?read(a,{q:'Fixture worker',limit:'50'}):i%3===1?read(m,{q:'Fixture worker',limit:'50'}):read(b,{q:'Fixture worker',limit:'50'})));
  for(const [i,[status,body]] of mixed.entries()){
   assert.equal(status,200);
   assert.equal(body.items.length,[50,1,0][i%3]);
  }
  const plan=db.prepare("EXPLAIN QUERY PLAN SELECT id FROM records WHERE tenant='demo' AND module='employees' AND status!='archived' ORDER BY title COLLATE NOCASE,id LIMIT 50").all();
  assert.ok(plan.some(x=>x.detail.includes('employee_directory_name')));

 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
