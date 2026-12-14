import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

test('opt-in tasks hand off atomically, enforce scope and paginate stable results',async()=>{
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
 const play=(c,module,action,data={})=>c('/api/action',{module,action,data});
 const ok=async(...args)=>{const [status,body]=await play(...args);assert.equal(status,200,JSON.stringify(body.error));return body;};
 const read=(c,query='')=>c('/api/workflow-tasks'+query);
 const ids=(t)=>t[1].items.map(x=>x.id);
 const defaultFlags={hireOnboarding:false,leavePayrollReview:false,expensePayrollReview:false,attendancePayrollReview:false};
 const flags=Object.fromEntries(Object.keys(defaultFlags).map(k=>[k,true]));
 const expense=async title=>(await ok(e,'expenses','submit-expense',{title,currency:'USD',amount:21,date:'2026-12-15'})).records.expenses.find(x=>x.title===title);
 const candidate=async (requisitionId,title,email,roleClient=a)=>{
  let x=(await ok(roleClient,'recruiting','add-candidate',{title,email,requisitionId})).records.recruiting.find(x=>x.title===title);
  for(const stage of ['screen','interview','offer'])await ok(roleClient,'recruiting',stage,{id:x.id});
  return x;
 };
 try{
  for(const [c,email] of [[a,'demo@arrowhr.example'],[m,'manager@arrowhr.example'],[e,'employee@arrowhr.example']])
   assert.equal((await c('/api/login',{email,password:'ArrowHR-Demo!2026'}))[0],200);
  assert.equal((await b('/api/trial',{name:'Foreign Admin',company:'Foreign Team',email:'foreign-workflow@example.test',password:'OnlySynthetic123!!'}))[0],201);
  assert.equal((await read(anon))[0],401);
  assert.equal((await read(e))[0],403);
  assert.deepEqual((await read(a))[1].settings,defaultFlags);
  assert.equal((await play(m,'workflow','preview-settings',flags))[0],403);
  const old=await expense('Before enable');
  await ok(a,'expenses','approve-expense',{id:old.id});
  assert.deepEqual(ids(await read(a)),[]);
  const preview=await ok(a,'workflow','preview-settings',flags);
  assert.deepEqual(preview.previous,defaultFlags);
  assert.equal((await play(b,'workflow','apply-settings',{...flags,token:preview.token,confirm:true}))[0],409);
  assert.equal((await play(a,'workflow','apply-settings',{...flags,token:preview.token}))[0],409);
  await ok(a,'workflow','apply-settings',{...flags,token:preview.token,confirm:true});
  assert.equal((await play(a,'workflow','apply-settings',{...flags,token:preview.token,confirm:true}))[0],409);
  assert.deepEqual(ids(await read(a)),[]); // Never backfill old employees or approvals.
  assert.deepEqual((await read(b))[1].settings,defaultFlags);
  const role=(await ok(a,'recruiting','open-role',{title:'Sample role',department:'Operations'})).records.recruiting[0];
  const x=await candidate(role.id,'Sensitive Fictional Candidate','synthetic-test@example.test');
  const payrollBefore=(await a('/api/state'))[1].records.payroll.length;
  const before=(await a('/api/state'))[1].records.lifecycle.length;
  db.exec("CREATE TRIGGER fail_test_task BEFORE INSERT ON workflow_tasks WHEN NEW.kind='onboarding' BEGIN SELECT RAISE(ABORT,'test fault'); END;");
  assert.equal((await play(a,'recruiting','hire',{id:x.id}))[0],500);
  const afterFault=(await a('/api/state'))[1].records;
  assert.equal(afterFault.recruiting.find(r=>r.id===x.id).status,'offered');
  assert.equal(afterFault.lifecycle.length,before);
  assert.deepEqual(ids(await read(a)),[]);
  db.exec('DROP TRIGGER fail_test_task');
  const successful=await ok(a,'recruiting','hire',{id:x.id});
  const hired=(await read(a))[1].items[0];
  assert.equal(hired.sourceId,x.id);
  assert.equal(hired.sourceModule,'recruiting');
  assert.equal(successful.records.employees.length,6);
  assert.equal(successful.records.lifecycle.length,before+1);
  const lifecycle=successful.records.lifecycle.find(r=>r.id===hired.linkedRecordId);
  assert.equal(lifecycle.data.workflowTaskId,hired.id);
  assert.equal(lifecycle.data.checklist.length,3);
  assert.ok(!JSON.stringify(lifecycle).includes('Sensitive Fictional Candidate'));
  assert.equal((await play(a,'recruiting','hire',{id:x.id}))[0],409);
  assert.deepEqual(ids(await read(a)),[hired.id]);
  assert.equal((await play(a,'workflow','assign',{id:hired.id,userId:'demo-manager'}))[0],409);
  const claim=await expense('Confidential source details');
  await ok(a,'expenses','approve-expense',{id:claim.id});
  await ok(m,'leave','approve',{id:(await m('/api/state'))[1].records.leave.find(x=>x.status==='pending').id});
  const exception=(await ok(e,'attendance','exception',{reason:'Sensitive reason fixture'})).records.attendance.find(x=>x.status==='exception-requested');
  await ok(m,'attendance','resolve-exception',{id:exception.id,approved:true});
  const rejected=(await ok(e,'attendance','exception',{reason:'Rejected exception fixture'})).records.attendance.find(x=>x.status==='exception-requested');
  await ok(m,'attendance','resolve-exception',{id:rejected.id,approved:false});
  assert.equal((await read(a))[1].items.length,4);
  assert.equal((await read(a,'?kind=attendance-payroll-review'))[1].items[0].sourceId,exception.id);
  const task=(await read(a,'?kind=expense-payroll-review'))[1].items[0];
  const eligible='/api/workflow-assignees?taskId='+task.id;
  const p1=(await a(eligible+'&limit=1'))[1];
  assert.equal(p1.items.length,1);assert.ok(p1.nextCursor);
  assert.equal((await a(eligible+'&limit=1&cursor='+p1.nextCursor))[1].items.length,1);
  assert.equal((await a(eligible+'&q=Omar'))[1].items[0].id,'demo-manager');
  const addAdmin=db.prepare("INSERT INTO users(id,tenant,email,name,role,password,employee_id) SELECT ?,'demo',?,?,'admin',password,NULL FROM users WHERE id='demo-admin'");
  tx(()=>{for(let i=0;i<510;i++){const label='test-admin-'+String(i).padStart(3,'0');addAdmin.run(label,label+'@example.test',label);}});
  const beyond=await a(eligible+'&q=test-admin-509');
  assert.equal(beyond[1].items[0].id,'test-admin-509');
  assert.equal((await b(eligible))[0],404);
  assert.equal((await m(eligible))[0],403);
  assert.equal((await play(b,'workflow','assign',{id:task.id,userId:'demo-manager'}))[0],404);
  assert.deepEqual(ids(await read(m)),[]);
  await ok(a,'workflow','assign',{id:task.id,userId:'demo-manager'});
  const view=(await read(m))[1].items[0];
  assert.equal(view.id,task.id);assert.equal(view.sourceId,undefined);assert.equal(view.sourceModule,undefined);
  assert.equal(view.canComplete,false);
  assert.ok(!JSON.stringify(view).includes('Confidential source details'));
  await ok(a,'organisation','set-manager',{employeeId:'E003',managerUserId:'demo-admin'});
  assert.deepEqual(ids(await read(m)),[]);
  assert.equal((await play(m,'workflow','start',{id:task.id}))[0],404);
  await ok(a,'organisation','set-manager',{employeeId:'E003',managerUserId:'demo-manager'});
  assert.equal((await play(m,'workflow','mark-ready',{id:task.id}))[0],409);
  await ok(m,'workflow','start',{id:task.id});
  await ok(m,'workflow','mark-ready',{id:task.id});
  assert.equal((await play(m,'workflow','complete',{id:task.id}))[0],403);
  await ok(a,'workflow','complete',{id:task.id});
  assert.equal((await read(a,'?state=completed'))[1].items[0].id,task.id);
  assert.equal((await read(a,'?state=completed'))[1].items[0].completedAt.length,24);
  assert.equal((await play(a,'workflow','complete',{id:task.id}))[0],409);
  assert.equal((await a('/api/state'))[1].records.payroll.length,payrollBefore);
  assert.ok((await a('/api/state'))[1].records.audit.some(r=>r.status==='workflow'&&r.title==='complete'&&r.data.target===task.id));
  assert.deepEqual(ids(await read(b)),[]);
  // Test same-timestamp keyset pages and isolation with 10,000 synthetic tasks.
  const put=db.prepare("INSERT INTO workflow_tasks(tenant,id,kind,state,source_module,source_id,created_at,updated_at) VALUES('demo',?,'onboarding','open','recruiting',?,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')");
  tx(()=>{for(let i=0;i<10000;i++)put.run('fixture-'+String(i).padStart(4,'0'),'source-'+i);});
  let cursor='',seen=[];
  do{
   const r=await read(a,'?kind=onboarding&limit=50'+(cursor?'&cursor='+cursor:''));
   assert.equal(r[0],200);assert.ok(r[1].items.length<=50);
   seen.push(...ids(r));cursor=r[1].nextCursor;
  }while(cursor);
  assert.equal(seen.length,10001);
  assert.equal(new Set(seen).size,10001);
  assert.deepEqual(seen.slice(1),seen.slice(1).sort().reverse());
  const cross=(await read(a,'?kind=onboarding&limit=50'))[1].nextCursor;
  assert.equal((await read(b,'?kind=onboarding&cursor='+cross))[0],400);
  assert.equal((await read(a,'?kind=leave-payroll-review&cursor='+cross))[0],400);
  assert.equal((await read(a,'?limit=51'))[0],400);
  assert.equal((await read(a,'?limit=1'))[1].items.length,1);
 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
