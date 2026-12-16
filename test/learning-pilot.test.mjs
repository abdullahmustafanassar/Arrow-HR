import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
process.env.ARROW_HR_DB=':memory:';
process.env.ARROW_HR_DEMO='1';
process.env.ARROW_HR_LEARNING_FIXTURE='1';
const {server}=await import('../server.mjs');

test('loopback course workflow requires assignment, opening, text evidence, and independent verification',async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const client=(origin=base)=>{
  let cookie='';
  return async(path,data)=>{
   const r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin}:{})},body:data?JSON.stringify(data):undefined});
   cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;return [r.status,await r.json()];
  };
 };
 const [a,e,m,b,anon]=Array.from({length:5},()=>client());
 const action=(who,action,data)=>who('/api/action',{module:'academy',action,data});
 const state=async who=>(await who('/api/state'))[1];
 const uid='E003';
 try{
  assert.equal((await anon('/api/state'))[0],401);
  for(const [who,email] of [[a,'demo'],[e,'employee'],[m,'manager']])assert.equal((await who('/api/login',{email:email+'@arrowhr.example',password:'ArrowHR-Demo!2026'}))[0],200);
  assert.equal((await b('/api/trial',{name:'Test Second Admin',company:'Second Fictional Egypt Company',email:'training-b@example.test',password:'SyntheticOnly123!'}))[0],201);

  const title='Fictional Egypt induction', notes='Read the synthetic examples and summarize the two scenarios.';
  const record=async (name,status,notes)=>{
   const [code,body]=await action(a,'create',{title:name,status,notes});
   assert.equal(code,200);
   return body.records.academy.find(x=>x.title===name).id;
  };
  const courseId=await record(title,'active',notes);
  const draftId=await record('Draft training','draft','Draft fixture instructions');
  assert.equal((await action(a,'assign-course',{courseId:draftId,employeeId:uid}))[0],409);
  assert.equal((await action(e,'assign-course',{courseId,employeeId:uid}))[0],403);
  assert.equal((await action(b,'assign-course',{courseId,employeeId:uid}))[0],404);
  assert.equal((await action(a,'assign-course',{courseId,employeeId:'E004'}))[0],404);

  const [created,initial]=await action(a,'assign-course',{courseId,employeeId:uid});
  assert.equal(created,200);
  const [{id,status:assigned}]=initial.learning.items;
  assert.equal(assigned,'assigned');
  assert.equal((await action(a,'assign-course',{courseId,employeeId:uid}))[0],409);
  assert.deepEqual((await state(m)).learning.items,[]);
  assert.deepEqual((await state(b)).learning.items,[]);
  assert.equal((await state(e)).records.academy.find(x=>x.id===courseId).data.notes,undefined);
  assert.equal((await state(e)).learning.items[0].instructions,undefined);
  assert.equal((await action(e,'submit-course',{id,evidence:'Trying before opening'}))[0],409);
  assert.equal((await action(a,'verify-course',{id}))[0],409);
  assert.equal((await action(m,'open-course',{id}))[0],404);
  assert.equal((await action(b,'verify-course',{id}))[0],404);

  assert.equal((await action(a,'update',{id:courseId,notes:'Changed later, not retroactive'}))[0],200);
  const [opened,afterOpen]=await action(e,'open-course',{id});
  assert.equal(opened,200);
  assert.equal(afterOpen.learning.items[0].instructions,notes);
  assert.equal(afterOpen.learning.items[0].status,'opened');
  assert.ok(afterOpen.learning.items[0].openedAt);
  assert.equal((await action(e,'open-course',{id}))[0],409);
  assert.equal((await action(e,'submit-course',{id,evidence:'x'.repeat(601)}))[0],400);
  const [submitted,pending]=await action(e,'submit-course',{id,evidence:'Completed fictional scenarios.\nThis is a test.'});
  assert.equal(submitted,200);
  assert.equal(pending.learning.items[0].status,'submitted');
  assert.equal(pending.learning.items[0].evidence,'Completed fictional scenarios. This is a test.');
  assert.equal((await action(e,'submit-course',{id,evidence:'Overwrite'}))[0],409);
  assert.equal((await action(e,'verify-course',{id}))[0],403);
  assert.equal((await action(a,'verify-course',{id}))[0],200);
  assert.equal((await action(a,'verify-course',{id}))[0],409);
  const complete=(await state(e)).learning.items[0];
  assert.equal(complete.status,'completed');
  assert.ok(complete.completedAt);
  assert.equal(complete.learner,undefined);
  assert.deepEqual((await state(m)).learning.items,[]);
  assert.deepEqual((await state(b)).learning.items,[]);
  const audit=(await state(a)).records.audit.filter(r=>r.status==='academy'&&r.data.target===id);
  assert.deepEqual(audit.map(r=>r.title).sort(),['assign-course','open-course','submit-course','verify-course'].sort());
  assert.ok(audit.every(r=>!JSON.stringify(r).includes('fictional scenarios')));
  assert.equal((await anon('/api/learning'))[0],401);
  assert.equal((await a('/api/learning?page=0'))[0],400);
  for(let i=0;i<25;i++){
   const extra=await record('Synthetic course '+i,'active',notes);
   assert.equal((await action(a,'assign-course',{courseId:extra,employeeId:uid}))[0],200);
  }
  const page1=(await e('/api/learning?page=1'))[1],page2=(await e('/api/learning?page=2'))[1];
  assert.equal(page1.items.length,25);assert.equal(page1.more,true);
  assert.equal(page2.items.length,1);assert.equal(page2.more,false);
  assert.equal(new Set([...page1.items,...page2.items].map(i=>i.id)).size,26);
  assert.deepEqual((await m('/api/learning'))[1].items,[]);
  assert.deepEqual((await b('/api/learning'))[1].items,[]);
  assert.equal((await fetch(base+'/portal-learning.js')).status,200);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('learning fixture refuses persistent databases, public bind, and origin override',()=>{
 for(const env of [
  {ARROW_HR_DB:'/tmp/training-should-never-be-created.sqlite'},
  {ARROW_HR_BIND:'0.0.0.0'},
  {ARROW_HR_ORIGIN:'https://production.invalid'},
 ]){
  // Use in-memory input for the binding/origin tests, and no persistent input
  // in the child that checks unsafe listener settings.
  const result=spawnSync(process.execPath,['--input-type=module','-e',"await import('./server.mjs')"],{
   cwd:new URL('..',import.meta.url),env:{...process.env,...env},encoding:'utf8',
  });
  assert.equal(result.status,1);
  assert.match(result.stderr,/Preview features require a loopback-only, in-memory demo/);
 }
});
