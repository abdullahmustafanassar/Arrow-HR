import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { startFixture, issuer, audience, subjects, origin } from './workerd-fixture.mjs';

test('isolated config cannot route to production, bypass asset gate, or mount live bindings', async()=>{
  const c=JSON.parse(await readFile(new URL('../wrangler.egypt-review.jsonc',import.meta.url),'utf8'));
  assert.equal(c.name,'arrow-hr-egypt-synthetic-preview');
  assert.equal(c.workers_dev,false);
  assert.equal(c.preview_urls,false);
  assert.equal(c.assets.run_worker_first,true);
  assert.deepEqual(c.durable_objects.bindings,[{name:'EGYPT_REVIEWER_STATE',class_name:'EgyptReviewerState'}]);
  for(const k of ['route','routes','services','account_id','vars','r2_buckets','kv_namespaces','d1_databases','queues'])
    assert.equal(c[k],undefined);
});
test('local workerd authentication, EN/AR portal, reviewer state isolation, quotas, expiry and reset',async()=>{
  const f=await startFixture();
  try{
    const a=await f.client(0), b=await f.client(1), anon=await f.client(null);
    for(const host of ['https://hr.arrowsolutions-eg.com','https://wrong.workers.dev','http://127.0.0.1']){
      assert.equal((await a('/portal/',{origin:host})).status,404);
      assert.equal((await a('/api/state',{origin:host})).status,404);
    }
    for(const path of ['/','/portal/','/portal/ar/','/portal.js','/api/session','/api/state']){
      const r=await anon(path);
      assert.equal(r.status,403);
      assert.equal(r.headers.get('cache-control'),'private, no-store');
      assert.match(r.headers.get('x-robots-tag'),/noindex/);
    }
    const negative=[
      await f.token(subjects[0],{aud:'d'.repeat(64)}),
      await f.token(subjects[0],{issuer:'https://other.cloudflareaccess.com'}),
      await f.token(subjects[0],{exp:'-10m'}),
      await f.token(subjects[0],{type:'org'}),
      await f.token('7335d417-61da-459d-899c-0a01c76a2f96'),
      'malformed',
    ];
    for(const token of negative)assert.equal((await a('/portal.js',{token})).status,403);
    assert.equal((await a('/api/state')).status,401);
    assert.equal((await a('/api/login',{data:f.login,requestOrigin:'https://example.test'})).status,403);
    assert.equal((await a('/api/action',{raw:'{"x":"'+ 'x'.repeat(24_000)+'"}'})).status,413);
    for(const [client,path] of [[a,'/portal/'],[b,'/portal/ar/']]){
      const r=await client(path);
      assert.equal(r.status,200);
      assert.match(await r.text(),/Synthetic Egypt pilot/);
      assert.equal((await client('/portal.js')).status,200);
      const login=await client('/api/login',{data:f.login});
      assert.equal(login.status,200,await debug(login));
      assert.match(login.headers.get('set-cookie'),/Secure/);
      assert.equal((await login.json()).user.role,'admin');
      assert.equal((await client('/api/workspace-preview/memberships')).status,200);
    }
    const cookie=a.cookie();
    assert.equal((await b('/api/state',{cookie})).status,401);
    const record={module:'recruiting',action:'open-role',data:{title:'One fictional reviewer role',department:'Operations'}};
    assert.equal((await a('/api/action',{data:record})).status,200);
    assert.equal((await (await b('/api/state')).json()).records.recruiting.some(x=>x.title===record.data.title),false);
    for(const path of ['/api/trial','/api/employee-documents','/api/employee-photo','/api/demo-request','/__test-expire'])
      assert.equal((await a(path,{data:{fixture:true}})).status,404);
    await f.applyStateFixture(0,'quota');
    assert.equal((await a('/api/action',{data:record})).status,429);
    await f.applyStateFixture(0,'expire');
    assert.equal((await a('/api/state')).status,401);
    assert.equal((await a('/api/login',{data:f.login})).status,200);
    assert.equal((await (await a('/api/state')).json()).records.recruiting.some(x=>x.title===record.data.title),false);
    assert.equal((await b('/api/state')).status,200);
  }finally{await f.dispose();}
});
const debug=async r=>r.status===200?'':await r.clone().text();
test('course evidence remains behind Access, private to the reviewer and learner, and resets with the synthetic DO',async()=>{
  const f=await startFixture();
  try{
    const admin=await f.client(0), manager=await f.client(0), learner=await f.client(0), other=await f.client(1), anon=await f.client(null);
    const call=(who,action,data={},options={})=>who('/api/action',{...options,data:{module:'academy',action,data}});
    const state=async who=>{
      const response=await who('/api/state');
      assert.equal(response.status,200,await debug(response));
      return response.json();
    };
    const auth=(who,username)=>who('/api/login',{data:{...f.login,email:username+'@arrowhr.example'}});
    assert.equal((await anon('/portal-learning.js')).status,403);
    assert.equal((await anon('/api/state')).status,403);
    assert.equal((await admin('/portal-learning.js',{origin:'https://hr.arrowsolutions-eg.com'})).status,404);
    assert.equal((await admin('/portal-learning.js')).status,200);
    for(const [c,email] of [[admin,'demo'],[manager,'manager'],[learner,'employee'],[other,'demo']])
      assert.equal((await auth(c,email)).status,200);
    const notes='Read the synthetic scenarios and submit a short summary.';
    const title='Fictional Cairo Academy induction';
    const q=await call(admin,'create',{title,notes,status:'active'});
    assert.equal(q.status,200,await debug(q));
    const course=(await q.json()).records.academy.find(r=>r.title===title);
    const prefix={courseId:course.id,employeeId:'E003'};
    assert.equal((await call(anon,'assign-course',prefix)).status,403);
    assert.equal((await call(admin,'assign-course',prefix,{requestOrigin:'https://example.test'})).status,403);
    assert.equal((await call(manager,'assign-course',prefix)).status,403);
    const assigned=await call(admin,'assign-course',prefix);
    assert.equal(assigned.status,200,await debug(assigned));
    const [{id}]=(await assigned.json()).learning;
    assert.equal((await state(learner)).learning[0].instructions,undefined);
    assert.equal((await state(learner)).records.academy.find(r=>r.id===course.id).data.notes,undefined);
    assert.equal((await call(other,'verify-course',{id})).status,404);
    assert.equal((await other('/api/state',{cookie:learner.cookie()})).status,401);
    assert.deepEqual((await state(manager)).learning,[]);
    assert.equal((await call(manager,'open-course',{id})).status,404);
    const opening=await call(learner,'open-course',{id});
    assert.equal(opening.status,200,await debug(opening));
    assert.equal((await opening.json()).learning[0].instructions,notes);
    const evidence='I finished the fictional course scenarios.';
    const submit=await call(learner,'submit-course',{id,evidence});
    assert.equal(submit.status,200,await debug(submit));
    assert.equal((await submit.json()).learning[0].status,'submitted');
    assert.equal((await call(learner,'verify-course',{id})).status,403);
    assert.equal((await call(admin,'verify-course',{id})).status,200);
    assert.equal((await state(learner)).learning[0].status,'completed');
    assert.deepEqual((await state(other)).learning,[]);
    assert.equal(JSON.stringify(await state(manager)).includes(evidence),false);
    assert.equal(JSON.stringify((await state(admin)).records.audit).includes(evidence),false);
    await f.applyStateFixture(0,'expire');
    assert.equal((await learner('/api/state')).status,401);
    assert.equal((await auth(admin,'demo')).status,200);
    assert.deepEqual((await state(admin)).learning,[]);
    assert.equal((await other('/api/state')).status,200);
  }finally{await f.dispose();}
});
