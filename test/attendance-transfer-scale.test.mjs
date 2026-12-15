import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

test('pending attendance register pages through 10,000 mixed transfer decisions',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON;');
 const prepare=db.prepare.bind(db);
 let lookups=0;
 db.prepare=(sql)=>{
  if(sql.includes('FROM employment_assignments a')||sql==='SELECT employee_id FROM users WHERE tenant=? AND id=?')lookups++;
  return prepare(sql);
 };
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
 const play=(c,module,action,data={})=>c('/api/action',{module,action,data});
 const ok=async(...args)=>{const [status,body]=await play(...args);assert.equal(status,200,JSON.stringify(body.error));return body;};
 const read=async(c,path='/api/state')=>(await c(path))[1];
 const date=x=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+x);return d.toISOString().slice(0,10);};
 let today;
 try{
  for(const [c,email] of [[a,'demo@arrowhr.example'],[m,'manager@arrowhr.example'],[e,'employee@arrowhr.example']])
   assert.equal((await c('/api/login',{email,password:'ArrowHR-Demo!2026'}))[0],200);
  assert.equal((await b('/api/trial',{name:'Foreign Admin',company:'Foreign Team',email:'foreign-attribution@example.test',password:'OnlySynthetic123!!'}))[0],201);
  today=(await read(a,'/api/legal-entities')).today;
  await ok(a,'settings','update',{workweek:[0,1,2,3,4,5,6]});
  const legal=async (action,data)=>ok(a,'legal-entities',action,data);
  const flags={hireOnboarding:false,leavePayrollReview:true,expensePayrollReview:false,attendancePayrollReview:true};
  const review=await ok(a,'workflow','preview-settings',flags);
  await ok(a,'workflow','apply-settings',{...flags,token:review.token,confirm:true});
  for(const [name,code,country] of [['Egypt Payroll Entity','EGYPT','EG'],['UK Operations','UK','GB']]){
   await legal('create-entity',{name,code,country,activeFrom:today});
   const entity=(await read(a,'/api/legal-entities?q='+code)).items[0];
   await legal('create-position',{entityId:entity.id,title:name,code:code+'-P',activeFrom:today});
   const p=(await read(a,'/api/legal-entities?view=positions&q='+code+'-P')).items[0];
   await legal('assign-position',{employeeId:'E003',positionId:p.id,effectiveFrom:code==='EGYPT'?today:date(3),...(code==='EGYPT'?{effectiveTo:date(2)}:{})});
  }

  const table=db.prepare('INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?)');
  const snap=db.prepare('INSERT INTO source_entity_attribution VALUES(?,?,?,?)');
  const stamp=today+'T09:00:00.000Z';
  const locked={currency:'EGP',net:12345},history={date:date(1),workedMinutes:420};
  const lockedRow=['demo','payroll','scale-locked','Historical synthetic payroll','locked',JSON.stringify(locked),'demo-admin',stamp,stamp];
  const oldRow=['demo','attendance','scale-history','Historical synthetic attendance','complete',JSON.stringify(history),'demo-employee',stamp,stamp];
  table.run(...lockedRow);table.run(...oldRow);
  tx(()=>{
   for(let i=0;i<10000;i++){
    const id='pending-scale-'+String(i).padStart(5,'0'),type=i%5,owner=i%10<5?'demo-employee':'demo-admin';
    const day=type===2?date(2):date(4);
    table.run('demo','attendance',id,'Scale fixture','exception-requested',JSON.stringify({date:day,reason:'Synthetic queue entry'}),owner,stamp,stamp);
    if(type!==3)snap.run('demo','attendance',id,JSON.stringify({status:'unassigned',attendanceReview:{submittedDay:today,crossesEntity:type===0&&owner==='demo-employee'}}));
   }
  });
  const filter={status:'exception-requested',q:'Scale fixture',limit:'50'};
  const register=(c,cursor)=>c('/api/attendance-register?'+new URLSearchParams({...filter,...(cursor?{cursor}:{})}));
  for(const [c,role,total] of [[a,'admin',10000],[m,'manager',5000],[e,'employee',5000],[b,'other organisation',0]]){
   let cursor=null,pages=0,maxLookups=0;
   const start=performance.now(),seen=[];
   do {
    lookups=0;
    const [status,body]=await register(c,cursor);
    assert.equal(status,200);
    maxLookups=Math.max(maxLookups,lookups);
    for(const row of body.items){
     const i=Number(row.id.slice(-5));
     assert.equal(row.id,'pending-scale-'+String(i).padStart(5,'0'));
     if(role!=='admin')assert.equal(i%10<5,true);
     assert.equal(row.requiresHrReview,i%10<5&&[0,1,4].includes(i%5)?true:undefined);
     assert.equal(Object.hasOwn(row,'entityAttribution'),role==='admin');
     assert.equal(JSON.stringify(row).includes('submittedDay'),false);
     seen.push(i);
    }
    cursor=body.nextCursor;pages++;
    assert.ok(pages<=200);
   }while(cursor);
   const expected=Array.from({length:10000},(_,i)=>9999-i).filter(i=>role==='admin'||((role==='manager'||role==='employee')&&i%10<5));
   assert.equal(seen.length,total);
   assert.deepEqual(seen,expected);
   console.log(role+' '+seen.length+' records over '+pages+' pages, max '+maxLookups+' hold lookups per page, '+Math.round(performance.now()-start)+'ms on loopback');
   assert.ok(maxLookups<=8,role+' hold lookups: '+maxLookups);
  }
  assert.equal((await play(m,'attendance','resolve-exception',{id:'pending-scale-00004',approved:true}))[0],403);
  assert.equal((await play(b,'attendance','resolve-exception',{id:'pending-scale-00004',approved:true}))[0],404);
  // A changed schedule is reflected in the next page request, not cached across requests.
  const update=db.prepare("UPDATE employment_assignments SET cancelled_at=? WHERE tenant='demo' AND employee_id='E003' AND effective_from=?");
  assert.equal(update.run(stamp,date(3)).changes,1);
  let [,page]=await register(m);
  assert.equal(page.items.find(r=>r.id==='pending-scale-09994').requiresHrReview,undefined);
  assert.equal(page.items.find(r=>r.id==='pending-scale-09990').requiresHrReview,true);
  assert.equal(update.run(null,date(3)).changes,1);
  [,page]=await register(m);
  assert.equal(page.items.find(r=>r.id==='pending-scale-09994').requiresHrReview,true);
  await ok(a,'attendance','resolve-exception',{id:'pending-scale-00004',approved:true});
  assert.equal((await play(a,'attendance','resolve-exception',{id:'pending-scale-00004',approved:true}))[0],409);
  assert.equal((await read(a,'/api/workflow-tasks')).items.filter(t=>t.sourceId==='pending-scale-00004').length,1);
  for(const expected of [lockedRow,oldRow]){
   const actual=db.prepare('SELECT * FROM records WHERE tenant=? AND module=? AND id=?').get(...expected.slice(0,3));
   assert.deepEqual(Object.values(actual),expected);
  }
 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
