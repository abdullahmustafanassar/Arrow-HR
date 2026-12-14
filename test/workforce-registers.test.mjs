import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

test('attendance and leave registers traverse 10,000 records each with current role scope',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON;');
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const {api,json}=createCore({db,transaction:tx,DEMO:true});
 const server=createServer(async(req,res)=>{
  try{await api(req,res,new URL(req.url,'http://localhost').pathname);}
  catch(e){json(res,e.status||500,{error:e.message});}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const client=()=>{let cookie='';return async(path,data)=>{
  const r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin:base}:{})},body:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;return [r.status,await r.json()];
 }};
 const a=client(),m=client(),e=client(),b=client(),anon=client();
 const read=(c,kind,s={})=>c('/api/'+kind+'-register?'+new URLSearchParams(s));
 const act=(c,module,action,data)=>c('/api/action',{module,action,data,view:'directory'});
 const put=db.prepare("INSERT INTO records VALUES ('demo',?,?,?,?,?,?,?,?)");
 const date='2025-01-01',stamp=date+'T11:00:00.000Z',old='2024-01-01T11:00:00.000Z';
 try{
  for(const [c,email] of [[a,'demo@arrowhr.example'],[m,'manager@arrowhr.example'],[e,'employee@arrowhr.example']]){
   const [status,body]=await c('/api/login',{email,password:'ArrowHR-Demo!2026',view:'directory'});
   assert.equal(status,200);assert.deepEqual(body.records,{});
  }
  assert.equal((await b('/api/trial',{name:'Separate Admin',company:'Separate organisation',email:'register-isolated@example.test',password:'DifferentFictional2026!'}))[0],201);
  assert.equal((await read(anon,'attendance'))[0],401);assert.equal((await read(anon,'leave'))[0],401);
  tx(()=>{
   for(const kind of ['attendance','leave']){
    const data=JSON.stringify(kind==='attendance'?{date,verification:'flexible',coordinates:'not returned'}:{employee:'Case Fixture',start:date,end:date,type:'personal',days:1,private:'not returned'});
    for(let i=0;i<10000;i++)put.run(kind,'fixture-'+String(i).padStart(5,'0'),'History Fixture',kind==='attendance'?'complete':'rejected',data,
      i%5===0?'demo-employee':i%5===1?'demo-manager':'demo-admin',stamp,stamp);
    put.run(kind,'archived-fixture','History Fixture','archived',data,'demo-employee',stamp,stamp);
   }
   put.run('leave','old-pending','Old للعرض % leave','pending',JSON.stringify({employee:'Maya Faris',start:'2024-01-01',end:'2024-01-01',type:'personal',days:1}),'demo-employee',old,old);
   put.run('attendance','old-exception','Old للعرض % exception','exception-requested',JSON.stringify({date:'2024-01-01',reason:'Missing punch'}),'demo-employee',old,old);
   db.prepare('INSERT INTO source_entity_attribution VALUES(?,?,?,?)').run('demo','leave','old-pending',JSON.stringify({status:'attributed',name:'Fictional Egypt Entity',code:'TEST',country:'EG'}));
  });
  const state=(await a('/api/state'))[1];
  assert.ok(!state.records.leave.some(r=>r.id==='old-pending')&&!state.records.attendance.some(r=>r.id==='old-exception'));
  for(const kind of ['attendance','leave']){
   const filter={q:'History Fixture',limit:'50',from:date,to:date};
   const seen=[];
   let cursor='';
   for(let page=0;page<200;page++){
    const [status,body]=await read(a,kind,{...filter,...(cursor?{cursor}:{})});
    assert.equal(status,200);
    assert.equal(body.items.length,50);
    for(const r of body.items){seen.push(r.id);assert.equal(r.data.private,undefined);assert.equal(r.data.coordinates,undefined);}
    cursor=body.nextCursor;
   }
   assert.equal(cursor,null);assert.equal(new Set(seen).size,10000);assert.deepEqual(seen,seen.toSorted().reverse());
   const [,first]=await read(a,kind,{...filter,limit:'2'});
   for(const [client,testKind,v] of [[b,kind,filter],[m,kind,filter],[a,kind,{...filter,status:kind==='leave'?'approved':'checked-in'}],[a,kind==='leave'?'attendance':'leave',filter]]){
    assert.equal((await read(client,testKind,{...v,cursor:first.nextCursor}))[0],400);
   }
   assert.equal((await read(a,kind,{limit:'51'}))[0],400);
   assert.equal((await read(a,kind,{from:'2025-02-30'}))[0],400);
   assert.equal((await read(a,kind,{from:'2026-01-01',to:'2025-01-01'}))[0],400);
   assert.deepEqual((await read(b,kind,filter))[1].items,[]);
  }
  const users=[a,m,e,b];
  const mixed=await Promise.all(Array.from({length:32},(_,i)=>read(users[i%4],i%2?'attendance':'leave',{q:'History Fixture',limit:'50'})));
  for(const [i,[status,batch]] of mixed.entries()){
   assert.equal(status,200);assert.equal(batch.items.length,i%4===3?0:50);
   for(const r of batch.items){
    const suffix=Number(r.id.slice(-5));
    if(i%4===1)assert.ok([0,1].includes(suffix%5));
    if(i%4===2)assert.ok(suffix%5===0);
    if(i%4!==0)assert.ok(!Object.hasOwn(r,'entityAttribution'));
   }
  }
  const [ar,lr]=await Promise.all([read(m,'attendance',{status:'exception-requested'}),read(m,'leave',{status:'pending',q:'للعرض %'})]);
  assert.equal(ar[1].items[0].id,'old-exception');assert.equal(lr[1].items[0].id,'old-pending');
  assert.equal((await read(a,'leave',{q:'للعرض %'}))[1].items[0].entityAttribution.name,'Fictional Egypt Entity');
  assert.equal((await act(b,'leave','approve',{id:'old-pending'}))[0],404);
  assert.equal((await act(e,'leave','approve',{id:'old-pending'}))[0],403);
  const [,mPage]=await read(m,'leave',{q:'History Fixture',limit:'1'});
  assert.ok(mPage.nextCursor);
  assert.equal((await act(a,'employees','update',{id:'E003',managerId:''}))[0],200);
  assert.equal((await read(m,'leave',{q:'للعرض'}))[1].items.length,0);
  assert.equal((await read(m,'attendance',{status:'exception-requested'}))[1].items.length,0);
  assert.equal((await read(m,'leave',{q:'History Fixture',limit:'1',cursor:mPage.nextCursor}))[1].items[0].own,true);
  assert.equal((await act(m,'leave','approve',{id:'old-pending'}))[0],403);
  assert.equal((await act(m,'attendance','resolve-exception',{id:'old-exception',approved:true}))[0],403);
  assert.equal((await act(a,'employees','update',{id:'E003',managerId:'demo-manager'}))[0],200);
  assert.equal((await act(m,'leave','approve',{id:'old-pending'}))[0],200);
  assert.equal((await act(m,'attendance','resolve-exception',{id:'old-exception',approved:true}))[0],200);
  assert.equal((await read(e,'leave',{q:'للعرض'}))[1].items[0].status,'approved');
  assert.equal((await read(e,'attendance',{q:'للعرض'}))[1].items[0].status,'exception-approved');
  assert.equal((await act(a,'users','deactivate',{id:'demo-manager'}))[0],200);
  assert.equal((await read(m,'leave'))[0],401);
  assert.equal((await read(m,'attendance'))[0],401);
  const plan=db.prepare("EXPLAIN QUERY PLAN SELECT r.* FROM records r WHERE r.tenant=? AND r.module IN ('attendance','leave') AND r.module=? AND r.status!='archived' ORDER BY r.created DESC,r.id DESC LIMIT 50").all('demo','leave');
  assert.ok(plan.some(x=>x.detail.includes('workforce_register_created')),JSON.stringify(plan));
  assert.ok(!plan.some(x=>x.detail.includes('TEMP B-TREE')),JSON.stringify(plan));
 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
