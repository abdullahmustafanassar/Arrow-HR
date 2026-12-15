import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

test('attendance and leave preserve attribution; qualifying transfers require an HR decision',async()=>{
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
  const old=(await read(a)).records.attendance.find(r=>r.status==='complete');
  assert.deepEqual(old.entityAttribution,{status:'legacy'});
  const exception=async (createdDate,reason)=>{
   const s=await ok(e,'attendance','exception',{date:createdDate,reason});
   const row=s.records.attendance.find(r=>r.data.reason===reason);
   assert.ok(!Object.hasOwn(row,'entityAttribution'));
   return row;
  };
  const noAssignment=await exception(today,'Before assignment');
  let futureBeforeSchedule;
  for(const [name,code,country] of [['Egypt Payroll Entity','EGYPT','EG'],['UK Operations','UK','GB']]){
   if(code==='UK')futureBeforeSchedule=await exception(date(3),'Filed before scheduling transfer');
   await legal('create-entity',{name,code,country,activeFrom:today});
   const entity=(await read(a,'/api/legal-entities?q='+code)).items[0];
   await legal('create-position',{entityId:entity.id,title:name,code:code+'-P',activeFrom:today});
   const p=(await read(a,'/api/legal-entities?view=positions&q='+code+'-P')).items[0];
   await legal('assign-position',{employeeId:'E003',positionId:p.id,effectiveFrom:code==='EGYPT'?today:date(3),...(code==='EGYPT'?{effectiveTo:date(2)}:{})});
  }
  assert.deepEqual((await read(a)).records.attendance.find(r=>r.id===noAssignment.id).entityAttribution,{status:'unassigned'});
  const cur=await exception(today,'Current-date exception');
  const egypt=(await read(a)).records.attendance.find(r=>r.id===cur.id).entityAttribution;
  assert.equal(egypt.status,'attributed');
  assert.equal(egypt.name,'Egypt Payroll Entity');
  const lastDay=await exception(date(2),'Final day before transfer');
  const firstDay=await exception(date(3),'First day in new entity');
  const future=await exception(date(4),'Future-date exception');
  await ok(m,'attendance','resolve-exception',{id:lastDay.id,approved:true});
  for(const c of [a,m,e]){
   const page=(await read(c,'/api/attendance-register?status=exception-requested')).items;
   for(const x of [firstDay,future,futureBeforeSchedule]){
    const row=page.find(y=>y.id===x.id);
    assert.equal(row?.requiresHrReview,true);
    assert.ok(!JSON.stringify(row).includes('submittedDay'));
    if(c!==a)assert.ok(!Object.hasOwn(row,'entityAttribution'));
   }
  }
  assert.equal((await read(e)).records.attendance.find(r=>r.id===firstDay.id).requiresHrReview,true);
  // Only the tenant's HR administrator can review these exceptions.
  for(const x of [firstDay,future,futureBeforeSchedule]){
   assert.equal((await play(m,'attendance','resolve-exception',{id:x.id,approved:true}))[0],403);
   assert.equal((await play(m,'attendance','resolve-exception',{id:x.id,approved:false}))[0],403);
   assert.equal((await play(b,'attendance','resolve-exception',{id:x.id,approved:true}))[0],404);
  }
  assert.ok(!(await read(a,'/api/workflow-tasks')).items.some(t=>[firstDay,future,futureBeforeSchedule].some(x=>x.id===t.sourceId)));
  db.prepare("INSERT INTO records VALUES('demo','payroll','locked-transfer','Locked reference estimate','locked',?,'demo-admin',?,?)").run(JSON.stringify({currency:'EGP',net:12345}),today,today);
  const oldPayroll=(await read(a)).records.payroll;
  assert.ok(oldPayroll.some(r=>r.id==='locked-transfer'&&r.status==='locked'));
  await ok(a,'attendance','resolve-exception',{id:firstDay.id,approved:true});
  await ok(a,'attendance','resolve-exception',{id:futureBeforeSchedule.id,approved:false});
  assert.equal((await play(a,'attendance','resolve-exception',{id:firstDay.id,approved:true}))[0],409);
  assert.equal((await read(a,'/api/workflow-tasks')).items.filter(t=>t.sourceId===firstDay.id).length,1);
  assert.equal((await read(a,'/api/workflow-tasks')).items.filter(t=>t.sourceId===futureBeforeSchedule.id).length,0);
  assert.deepEqual((await read(a)).records.payroll,oldPayroll);
  await ok(m,'attendance','resolve-exception',{id:noAssignment.id,approved:false});

  assert.equal((await read(a)).records.attendance.find(r=>r.id===future.id).entityAttribution.country,'GB');
  const inSession=await ok(e,'attendance','check-in');
  const punch=inSession.records.attendance.find(r=>r.status==='checked-in');
  await ok(e,'attendance','check-out');
  assert.deepEqual((await read(a)).records.attendance.find(r=>r.id===punch.id).entityAttribution,egypt);
  const getLeave=async (start,end,title)=>{
   const s=await ok(e,'leave','request',{title,type:'Personal leave',start,end,entityAttribution:{status:'attributed',name:'FORGED'}});
   const row=s.records.leave.find(r=>r.title===title);
   assert.ok(!Object.hasOwn(row,'entityAttribution'));
   return row;
  };
  const partial=await getLeave(date(-2),today,'Partial');
  const crossing=await getLeave(date(2),date(3),'Cross-country');
  const entire=await getLeave(date(37),date(38),'Future within one entity');
  let leave=(await read(a)).records.leave;
  assert.equal(leave.find(r=>r.id===partial.id).entityAttribution.status,'unresolved');
  assert.equal(leave.find(r=>r.id===crossing.id).entityAttribution.status,'mixed');
  assert.equal(leave.find(r=>r.id===entire.id).entityAttribution.country,'GB');
  await legal('update-entity',{id:egypt.entityId,name:'Renamed Entity',code:'UPDATED',country:'EG',activeFrom:today});
  await ok(m,'attendance','resolve-exception',{id:cur.id,approved:true});
  const managerQueue=(await read(m,'/api/leave-register?q=Cross-country')).items;
  const employeeQueue=(await read(e,'/api/leave-register?q=Cross-country')).items;
  for(const row of [...managerQueue,...employeeQueue]){
   assert.equal(row.requiresHrReview,true);
   assert.ok(!Object.hasOwn(row,'entityAttribution'));
  }
  assert.equal(managerQueue.length,1);assert.equal(employeeQueue.length,1);
  assert.equal((await play(m,'leave','approve',{id:crossing.id,requiresHrReview:false}))[0],403);
  assert.equal((await play(m,'vacations','reject',{id:crossing.id}))[0],403);
  assert.equal((await play(b,'leave','approve',{id:crossing.id}))[0],404);
  assert.ok(!(await read(a,'/api/workflow-tasks')).items.some(t=>t.sourceId===crossing.id));
  assert.equal((await read(a)).records.leave.find(r=>r.id===crossing.id).status,'pending');
  await ok(m,'leave','approve',{id:entire.id});
  await ok(a,'leave','approve',{id:crossing.id});
  assert.equal((await play(a,'leave','approve',{id:crossing.id}))[0],409);
  assert.equal((await read(a,'/api/workflow-tasks')).items.filter(t=>t.sourceId===crossing.id).length,1);
  // Simulate genuine pre-release pending source, not a newly computed snapshot.
  db.prepare("INSERT INTO records VALUES('demo','attendance','legacy-exception','Old exception','exception-requested',?,'demo-employee',?,?)").run(JSON.stringify({date:today,reason:'legacy'}),today,today);
  await ok(m,'attendance','resolve-exception',{id:'legacy-exception',approved:true});
  const adminTasks=(await read(a,'/api/workflow-tasks')).items;
  const adminTask=adminTasks.find(t=>t.sourceId===cur.id);
  assert.deepEqual(adminTask.entityAttribution,egypt);
  assert.equal(adminTasks.find(t=>t.sourceId===crossing.id).entityAttribution.status,'mixed');
  assert.equal(adminTasks.find(t=>t.sourceId==='legacy-exception').entityAttribution.status,'legacy');
  await ok(a,'workflow','assign',{id:adminTask.id,userId:'demo-manager'});
  const managerTask=(await read(m,'/api/workflow-tasks')).items.find(t=>t.id===adminTask.id);
  assert.ok(managerTask&&!Object.hasOwn(managerTask,'entityAttribution'));
  const managerRows=(await read(m)).records;
  assert.ok(managerRows.leave.some(r=>r.id===crossing.id&&!Object.hasOwn(r,'entityAttribution')));
  assert.ok(!JSON.stringify(managerRows).includes('Egypt Payroll Entity'));
  assert.deepEqual((await read(b,'/api/workflow-tasks')).items,[]);
  assert.equal((await read(b)).records.attendance.length,0);
  await ok(a,'users','set-role',{id:'demo-manager',role:'employee'});
  assert.equal((await play(m,'attendance','resolve-exception',{id:future.id,approved:true}))[0],401);
  assert.equal((await m('/api/login',{email:'manager@arrowhr.example',password:'ArrowHR-Demo!2026'}))[0],200);
  assert.equal((await play(m,'attendance','resolve-exception',{id:future.id,approved:true}))[0],403);
  await ok(a,'attendance','resolve-exception',{id:future.id,approved:true});
  assert.deepEqual((await read(a)).records.payroll,oldPayroll);
  db.exec("CREATE TRIGGER deny_snapshot BEFORE INSERT ON source_entity_attribution BEGIN SELECT RAISE(ABORT,'test-only error'); END;");
  assert.equal((await play(e,'attendance','exception',{date:today,reason:'Should roll back'}))[0],500);
  assert.ok(!(await read(a)).records.attendance.some(r=>r.data.reason==='Should roll back'));
 }finally{
  await new Promise(resolve=>server.close(resolve));db.close();
 }
});
