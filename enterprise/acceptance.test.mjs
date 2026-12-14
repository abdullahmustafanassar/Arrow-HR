import assert from 'node:assert/strict';
import {test,before,after} from 'node:test';
import {createPreview} from './preview-db.mjs';
import {view,submit,decide,history} from './service.mjs';
import {start} from './preview.mjs';

const emp={tenant:'atlas',id:'emp'},mgr={tenant:'atlas',id:'mgr'},hr={tenant:'atlas',id:'hr'},gulf={tenant:'atlas',id:'uae'},cedar={tenant:'cedar',id:'hr'};
const range={kind:'annual',starts:'2027-02-01',ends:'2027-02-04'};
const approve=version=>({action:'approve',version});
const is=status=>e=>e.status===status;
let db;
before(async()=>{db=await createPreview({large:true});});
after(async()=>{await db.close();});

test('bounds the directory to 25 rows, can seek the next page, and filters by legal entity',async()=>{
 const first=await view(db,hr);
 assert.equal(first.people.length,25);assert.equal(first.entities.length,2);assert.ok(first.next);
 const next=await view(db,hr,{after:first.next});
 assert.equal(next.people.length,25);assert.ok(next.people[0].id>first.people[24].id);
 const subset=await view(db,hr,{entity:'ae',q:'Staff'});
 assert.ok(subset.people.length);assert.ok(subset.people.every(r=>r.region==='AE'));
});
test('requires membership, and scopes employee and direct-manager directory access',async()=>{
 await assert.rejects(view(db,null),is(401));
 await assert.rejects(view(db,{tenant:'nope',id:'hr'}),is(403));
 assert.deepEqual((await view(db,emp)).people.map(p=>p.id),['emp']);
 assert.deepEqual((await view(db,mgr,{q:'Regional lead'})).people,[]);
 assert.ok((await view(db,gulf)).people.every(p=>p.region==='AE'));
 assert.ok((await view(db,cedar)).people.every(p=>p.entity==='Cedar Egypt'));
});
test('database RLS blocks unscoped and cross-tenant reads even without application WHERE clauses',async()=>{
 await db.transaction(async c=>{
  assert.equal((await c.query('select * from person limit 1')).rows.length,0);
  await c.query("select set_config('arrow.tenant','cedar',true)");
  const res=await c.query('select tenant from person');
  assert.equal(res.rows.length,3);assert.ok(res.rows.every(r=>r.tenant==='cedar'));
 });
 await db.transaction(async c=>assert.equal((await c.query('select * from tenant')).rows.length,0));
 await assert.rejects(db.transaction(async c=>{
  await c.query("select set_config('arrow.tenant','cedar',true)");
  await c.query("insert into absence(tenant,id,person,approver,kind,starts,ends) values('atlas','00000000-0000-4000-8000-000000000000','emp','mgr','annual','2027-02-01','2027-02-02')");
 }),/row-level security/);
});
test('enforces data validation and rejects requests without an eligible manager',async()=>{
 await assert.rejects(submit(db,emp,{...range,starts:'2027-02-30'}),is(400));
 await assert.rejects(submit(db,emp,{...range,ends:'2028-03-01'}),is(400));
 await assert.rejects(submit(db,emp,{...range,kind:'overtime'}),is(400));
 await assert.rejects(submit(db,mgr,range),is(409));
});
test('runs two stages in order, rejects self-approval, stale versions, and other tenants',async()=>{
 const a=await submit(db,emp,range);
 await assert.rejects(submit(db,emp,range),is(409));
 await assert.rejects(decide(db,emp,a.id,approve(1)),is(403));
 await assert.rejects(decide(db,gulf,a.id,approve(1)),is(404));
 await assert.rejects(decide(db,cedar,a.id,approve(1)),is(404));
 await assert.rejects(decide(db,hr,a.id,approve(1)),is(403));
 const outcomes=await Promise.allSettled([decide(db,mgr,a.id,approve(1)),decide(db,mgr,a.id,approve(1))]);
 assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(outcomes.find(r=>r.status==='rejected').reason.status,409);
 await assert.rejects(decide(db,mgr,a.id,approve(2)),is(403));
 assert.equal((await decide(db,hr,a.id,approve(2))).state,'approved');
 assert.deepEqual((await history(db,emp,a.id)).map(x=>x.to_state),['manager','hr','approved']);
 await assert.rejects(history(db,cedar,a.id),is(404));
});
test('supports declines, employee withdrawals, and prevents audit edits through the application role',async()=>{
 const other={...range,starts:'2027-02-15',ends:'2027-02-17'};
 const a=await submit(db,emp,other);
 await assert.rejects(decide(db,mgr,a.id,{action:'withdraw',version:1}),is(403));
 assert.equal((await decide(db,mgr,a.id,{action:'decline',version:1})).state,'declined');
 const b=await submit(db,emp,other);
 assert.equal((await decide(db,emp,b.id,{action:'withdraw',version:1})).state,'withdrawn');
 await assert.rejects(db.transaction(async c=>{
  await c.query("select set_config('arrow.tenant','atlas',true)");
  await c.query("delete from audit where tenant='atlas'");
 }),/permission denied/);
});
test('rolls back an inserted request if writing its audit event fails',async()=>{
 const faultDB={transaction:work=>db.transaction(c=>work({query:(sql,args)=>{
  if(sql.startsWith('insert into audit')) throw Error('Simulated audit failure');
  return c.query(sql,args);
 }}))};
 const other={...range,starts:'2027-03-01',ends:'2027-03-03'};
 await assert.rejects(submit(faultDB,emp,other),/Simulated/);
 assert.ok((await submit(db,emp,other)).id);
});
test('entry point uses a loopback-only noindex UI and a guarded API',async()=>{
 const app=await start();
 try{
  const page=await fetch(app.url);assert.equal(page.status,200);assert.match(page.headers.get('x-robots-tag'),/noindex/);
  assert.equal((await fetch(app.url+'/api/workspace')).status,401);
  assert.equal((await fetch(app.url+'/api/workspace',{headers:{'x-arrow-demo-role':'emp',origin:'https://example.invalid'}})).status,403);
  const r=await fetch(app.url+'/api/workspace',{headers:{'x-arrow-demo-role':'emp'}});assert.equal(r.status,200);assert.equal((await r.json()).viewer.name,'Noura Hassan');
 }finally{await app.close();}
});

test('lifecycle onboarding/offboarding: group assignment, owner-only steps, history and database tenant boundaries',async()=>{
 const {createJourney,journeys,completeTask}=await import('./lifecycle.mjs');
 await assert.rejects(createJourney(db,emp,{person:'emp',kind:'onboard'}),is(403));
 await assert.rejects(createJourney(db,hr,{person:'mgr',kind:'onboard'}),is(404));
 const a=await createJourney(db,hr,{person:'emp',kind:'onboard'});
 await assert.rejects(createJourney(db,hr,{person:'emp',kind:'onboard'}),is(409));
 assert.equal((await journeys(db,emp)).records[0].tasks.length,3);
 assert.equal((await journeys(db,gulf)).records.length,0);
 assert.equal((await journeys(db,cedar)).records.length,0);
 await assert.rejects(completeTask(db,cedar,a.id,'review-policy'),is(404));
 await assert.rejects(completeTask(db,emp,a.id,'welcome-meeting'),is(404));
 await completeTask(db,emp,a.id,'review-policy');
 await completeTask(db,mgr,a.id,'welcome-meeting');
 await completeTask(db,hr,a.id,'confirm-documents');
 await assert.rejects(completeTask(db,hr,a.id,'confirm-documents'),is(409));
 const j=(await journeys(db,hr)).records.find(r=>r.id===a.id);
 assert.equal(j.tasks.filter(t=>t.completed).length,3);
 assert.equal(j.events.length,4);
 assert.ok((await createJourney(db,hr,{person:'emp',kind:'offboard'})).id);
 await db.transaction(async c=>{await c.query("select set_config('arrow.tenant','cedar',true)");assert.equal((await c.query('select * from lifecycle')).rows.length,0);});
 await assert.rejects(db.transaction(async c=>{await c.query("select set_config('arrow.tenant','atlas',true)");await c.query('delete from lifecycle_event');}),/permission denied/);
});

test('a synthetic journey survives disconnect and reopening a persistent local preview database',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createJourney,journeys}=await import('./lifecycle.mjs');
 const dir=await mkdtemp(join(tmpdir(),'arrow-journey-test-'));
 try{
  const writable=await createPreview({dataDir:join(dir,'db')});
  let j;
  try{j=await createJourney(writable,hr,{person:'emp',kind:'onboard'});}finally{await writable.close();}
  const reopened=await createPreview({dataDir:join(dir,'db')});
  try{assert.equal((await journeys(reopened,emp)).records[0].id,j.id);}finally{await reopened.close();}
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('talent review: assignment, progress, role transitions, isolation and development history',async()=>{
 const {start}=await import('./preview.mjs');
 const app=await start();
 const request=async(role,path,body)=>{const res=await fetch(app.url+path,{
  headers:{'x-arrow-demo-role':role,...(body?{'Content-Type':'application/json'}:{})},
  ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  return [res.status,await res.json()];
 };
 try{
  const assignment={person:'emp',cycle:'2027 Q1',goal:'Complete synthetic policy training'};
  assert.equal((await request('emp','/api/talent',assignment))[0],403);
  const [created,{id}]=await request('hr','/api/talent',assignment);
  assert.equal(created,201);
  assert.equal((await request('hr','/api/talent',assignment))[0],409);
  const p='/api/talent/'+id;
  assert.equal((await request('cedar',p))[0],404);
  assert.equal((await request('gulf',p))[0],404);
  assert.equal((await request('mgr',p,{action:'review',version:1,note:'Not yet'}))[0],403);
  assert.equal((await request('emp',p,{action:'progress',version:1,progress:101}))[0],400);
  assert.equal((await request('emp',p,{action:'progress',version:1,progress:40}))[0],200);
  assert.equal((await request('emp',p,{action:'submit',version:1,progress:80,note:'stale'}))[0],409);
  assert.equal((await request('emp',p,{action:'submit',version:2,progress:80,note:'Training started'}))[0],200);
  assert.equal((await request('hr',p,{action:'review',version:3,note:'Not assigned'}))[0],403);
  assert.equal((await request('mgr',p,{action:'review',version:3,note:'Good progress',development:'Run a team workshop'}))[0],200);
  assert.equal((await request('emp',p,{action:'develop',version:4}))[0],200);
  const my=(await request('emp','/api/talent'))[1].reviews[0];
  assert.equal(my.development_done,true);assert.equal(my.progress,80);assert.equal(my.stage,'complete');
  assert.equal((await request('cedar','/api/talent'))[1].reviews.length,0);
  const audit=(await request('hr',p))[1];
  assert.deepEqual(audit.map(e=>e.action),['develop','review','submit','progress','assign']);
 }finally{await app.close();}
});

test('work profile: self-service phone, HR fields, audit and separate company',async()=>{
 const app=await start();
 const req=async(role,person,body)=>await fetch(app.url+'/api/profiles/'+person,{
 headers:{'x-arrow-demo-role':role,...(body?{'content-type':'application/json'}:{})},
 ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 try{
  let r=await req('emp','emp');assert.equal(r.status,200);assert.equal((await r.json()).version,0);
  assert.equal((await req('emp','emp',{version:0,department:'Not allowed'})).status,403);
  assert.equal((await req('mgr','emp',{version:0,phone:'123456'})).status,403);
  assert.equal((await req('gulf','emp')).status,404);
  assert.equal((await req('emp','emp',{version:0,phone:'123456'})).status,200);
  assert.equal((await req('hr','emp',{version:0,department:'Operations'})).status,409);
  assert.equal((await req('hr','emp',{version:1,department:'Operations',cost_center:'CC-01'})).status,200);
  const info=await (await req('emp','emp')).json();
  assert.equal(info.phone,'123456');assert.equal(info.department,'Operations');
  assert.equal(info.manager,'Omar Saleh');assert.equal(info.events.length,2);
  const related=await (await req('mgr','emp')).json();assert.equal(related.events.length,0);
  const other=await (await req('cedar','emp')).json();assert.equal(other.department,null);
 }finally{await app.close();}
});
