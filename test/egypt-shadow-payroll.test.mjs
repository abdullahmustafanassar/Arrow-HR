import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

// Synthetic Egypt workflow only. These are manual test inputs, not statutory
// deductions, a payment instruction, or a legally valid payslip.
test('Egypt pilot: reviewed attendance and leave do not alter a locked EGP shadow estimate', async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON;');
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const {api,json}=createCore({db,transaction:tx,DEMO:true});
 const server=createServer(async(req,res)=>{
  try{await api(req,res,new URL(req.url,'http://localhost').pathname);}
  catch(e){json(res,e.status||500,{error:e.status?e.message:'Unexpected test failure.'});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+server.address().port;
 const client=()=>{let cookie='';return async(path,data)=>{
  const r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin:base}:{})},body:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;
  return [r.status,await r.json()];
 };};
 const admin=client(), manager=client(), employee=client(), foreign=client();
 const action=(c,module,a,data={})=>c('/api/action',{module,action:a,data});
 const state=async c=>(await c('/api/state'))[1];
 const taskList=async(c,kind)=>(await c('/api/workflow-tasks?kind='+kind))[1].items;
 const ok=async(p,want=200)=>{const [status,body]=await p;assert.equal(status,want,body.error);return body;};
 try{
  for(const [c,email] of [[admin,'demo@arrowhr.example'],[manager,'manager@arrowhr.example'],[employee,'employee@arrowhr.example']])
   await ok(c('/api/login',{email,password:'ArrowHR-Demo!2026'}));
  await ok(foreign('/api/trial',{name:'Synthetic reviewer',company:'Second synthetic tenant',email:'egypt-shadow-isolated@example.test',password:'OnlySynthetic123!!'}),201);
  const select=async(country,mode,client=admin)=>{
   const p=await ok(action(client,'settings','preview-policy',{country,mode}));
   const apply=()=>action(client,'settings','activate-policy',{country,mode,token:p.token,confirm:true});
   return {p,apply};
  };
  const egypt=await select('EG','defaults');
  assert.equal(egypt.p.pack.statutory,false);
  const effective=await ok(egypt.apply());
  const revision=effective.countryPolicy.active.revision;
  assert.ok(Number.isFinite(Date.parse(effective.countryPolicy.active.effectiveAt)));
  assert.equal(effective.settings.currency,'EGP');
  assert.equal(effective.settings.timezone,'Africa/Cairo');

  const flags={hireOnboarding:false,leavePayrollReview:true,expensePayrollReview:false,attendancePayrollReview:true};
  const wf=await ok(action(admin,'workflow','preview-settings',flags));
  await ok(action(admin,'workflow','apply-settings',{...flags,token:wf.token,confirm:true}));

  const month='2030-04';
  const shadow=await ok(action(admin,'salary','calculate',{title:'Synthetic EGP estimate (no payout)',period:month,employeeId:'E003',base:'100.50',allowances:'5.10',deductions:'6.15'}));
  const estimate=shadow.records.payroll.find(r=>r.title==='Synthetic EGP estimate (no payout)');
  assert.deepEqual([estimate.data.currency,estimate.data.netMinor,estimate.data.estimateOnly,estimate.data.policyRevision],['EGP',9945,true,revision]);
  await ok(action(admin,'salary','lock',{id:estimate.id}),409);
  await ok(action(admin,'salary','approve',{id:estimate.id}));
  await ok(action(admin,'salary','lock',{id:estimate.id}));
  const locked=(await state(admin)).records.payroll.find(r=>r.id===estimate.id);

  const request=await ok(action(employee,'leave','request',{title:'Synthetic April leave',start:month+'-07',end:month+'-08'}));
  const leave=request.records.leave.find(r=>r.title==='Synthetic April leave');
  const exception=(await ok(action(employee,'attendance','exception',{date:month+'-06',reason:'Synthetic punch exception'}))).records.attendance.find(r=>r.data.date===month+'-06'&&r.status==='exception-requested');
  const rejected=(await ok(action(employee,'attendance','exception',{date:month+'-10',reason:'Do not hand off rejected input'}))).records.attendance.find(r=>r.data.date===month+'-10'&&r.status==='exception-requested');
  assert.deepEqual(await taskList(admin,'leave-payroll-review'),[]);
  assert.deepEqual(await taskList(admin,'attendance-payroll-review'),[]);
  await ok(action(employee,'leave','approve',{id:leave.id}),403);
  await ok(action(foreign,'attendance','resolve-exception',{id:exception.id,approved:true}),404);
  await ok(action(manager,'leave','approve',{id:leave.id}));
  await ok(action(manager,'attendance','resolve-exception',{id:exception.id,approved:true}));
  await ok(action(manager,'attendance','resolve-exception',{id:rejected.id,approved:false}));
  await ok(action(manager,'leave','approve',{id:leave.id}),409);
  const leaveTasks=await taskList(admin,'leave-payroll-review');
  const attendanceTasks=await taskList(admin,'attendance-payroll-review');
  assert.deepEqual(leaveTasks.map(t=>t.sourceId),[leave.id]);
  assert.deepEqual(attendanceTasks.map(t=>t.sourceId),[exception.id]);
  assert.deepEqual(await taskList(foreign,'attendance-payroll-review'),[]);
  assert.deepEqual((await state(employee)).records.payroll,[]);

  for(const task of [...leaveTasks,...attendanceTasks]){
   assert.equal(task.state,'open');
   await ok(action(admin,'workflow','assign',{id:task.id,userId:'demo-manager'}));
   await ok(action(manager,'workflow','start',{id:task.id}));
   await ok(action(manager,'workflow','mark-ready',{id:task.id}));
   await ok(action(manager,'workflow','complete',{id:task.id}),403);
   await ok(action(admin,'workflow','complete',{id:task.id}));
   await ok(action(admin,'workflow','complete',{id:task.id}),409);
  }
  const completed=await ok(admin('/api/workflow-tasks?state=completed'));
  assert.deepEqual(new Set(completed.items.map(t=>t.sourceId)),new Set([leave.id,exception.id]));
  await ok((await select('custom','preserve')).apply());
  const final=await state(admin);
  assert.notEqual(final.countryPolicy.active.revision,revision);
  assert.deepEqual(final.records.payroll.find(r=>r.id===estimate.id),locked);
  assert.equal(final.records.payroll.length,shadow.records.payroll.length);
  assert.equal((await action(admin,'payroll','pay',{id:estimate.id}))[0],409);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  db.close();
 }
});
