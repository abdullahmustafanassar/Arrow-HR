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
