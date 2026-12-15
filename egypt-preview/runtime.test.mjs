import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import test from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createPreviewServer, fromEnvironment, reviewHost } from './runtime.mjs';

const issuer='https://synthetic-example.cloudflareaccess.com';
const audience='a'.repeat(64);
const subjects=['7335d417-61da-459d-899c-0a01c76a2f94','7335d417-61da-459d-899c-0a01c76a2f95'];
const origin='https://'+reviewHost;
const config={issuer,audience,reviewerSubjects:subjects};
const login={email:'demo@arrowhr.example',password:'ArrowHR-Demo!2026'};
let settings;

test('dedicated deployment refuses production/default/missing or non-Access configuration', () => {
  settings={EGYPT_PREVIEW_HOST:reviewHost,EGYPT_PREVIEW_ACCESS_ISSUER:issuer,EGYPT_PREVIEW_ACCESS_AUD:audience,EGYPT_PREVIEW_REVIEWER_SUBS:subjects.join(',')};
  assert.deepEqual(fromEnvironment(settings),config);
  for (const h of ['hr.arrowsolutions-eg.com','arrowsolutions-eg.com','localhost','default.vercel.app','']) {
    assert.throws(()=>fromEnvironment({...settings,EGYPT_PREVIEW_HOST:h}));
  }
  for (const u of ['https://synthetic-example.cloudflareaccess.com.evil.test','http://team.cloudflareaccess.com','https://team.cloudflareaccess.com/unsafe','']) {
    assert.throws(()=>fromEnvironment({...settings,EGYPT_PREVIEW_ACCESS_ISSUER:u}));
  }
  assert.throws(()=>fromEnvironment({...settings,EGYPT_PREVIEW_ACCESS_AUD:''}));
  assert.throws(()=>fromEnvironment({...settings,EGYPT_PREVIEW_REVIEWER_SUBS:subjects[0]+','+subjects[0]}));
});
test('Access application token gate, EN/AR sign-in, two isolated reviewer stores and restart reset', async () => {
  const { publicKey, privateKey }=await generateKeyPair('RS256');
  const jwk=await exportJWK(publicKey); jwk.kid='local-review-test';
  const keys=createLocalJWKSet({keys:[jwk]});
  const makeToken = (sub, fields={}, claims={}) => new SignJWT({type:'app',email:'fictional@example.test',...claims})
    .setProtectedHeader({alg:'RS256',kid:jwk.kid}).setIssuer(fields.issuer||issuer)
    .setAudience(fields.aud||audience).setSubject(sub).setIssuedAt()
    .setNotBefore(fields.nbf||'0s').setExpirationTime(fields.exp||'10m').sign(privateKey);
  async function start() {
    const server=createPreviewServer(config,keys);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    return {base:'http://127.0.0.1:'+server.address().port, close:()=>new Promise(ok=>server.close(ok))};
  }
  const aToken=await makeToken(subjects[0]), bToken=await makeToken(subjects[1]);
  const normal=await start();
  function client(base, token) {
    let cookie='';
    return async (path,options={}) => {
      const data = options.data, method=options.method || (data?'POST':'GET');
      const headers={host:options.host||reviewHost,cookie:options.cookie ?? cookie};
      if (token) headers['cf-access-jwt-assertion']=token;
      if (data) Object.assign(headers,{origin:options.origin||origin,'content-type':'application/json'});
      return await new Promise((resolve,reject)=>{
        const req=request(base+path,{method,headers},res=>{
          const payload=[];
          res.on('data',c=>payload.push(c));
          res.on('error',reject);
          res.on('end',()=>{
            const c=res.headers['set-cookie']||[];
            if(c.length) cookie=c[0].split(';')[0];
            const body=Buffer.concat(payload).toString('utf8');
            resolve({status:res.statusCode,headers:{get:n=>res.headers[n],getSetCookie:()=>c},
              body:res.headers['content-type']?.startsWith('application/json')?JSON.parse(body):body,cookie});
          });
        });
        req.on('error',reject);
        req.end(data?JSON.stringify(data):undefined);
      });
    };
  }
  const a=client(normal.base,aToken), b=client(normal.base,bToken), anon=client(normal.base,null);
  let liveCookie;
  try {
    for (const host of ['hr.arrowsolutions-eg.com','default.vercel.app','127.0.0.1'])
      assert.equal((await a('/portal/',{host})).status,404);
    for (const path of ['/','/portal/','/portal/ar/','/portal.js','/api/state','/api/workspace-preview/memberships']) {
      const r=await anon(path);
      assert.equal(r.status,403);
      assert.match(r.headers.get('cache-control'),/no-store/);
      assert.match(r.headers.get('x-robots-tag'),/noindex/);
    }
    for (const token of [
      await makeToken(subjects[0],{aud:'b'.repeat(64)}),
      await makeToken(subjects[0],{issuer:'https://other.cloudflareaccess.com'}),
      await makeToken(subjects[0],{exp:'-15m'}),
      await makeToken(subjects[0],{nbf:'10m'}),
      await makeToken(subjects[0],{},{type:'org'}),
      await makeToken(subjects[0],{},{email:null}),
      await makeToken('7335d417-61da-459d-899c-0a01c76a2f96'),
      'unrecognized',
    ]) assert.equal((await client(normal.base,token)('/portal/')).status,403);
    assert.equal((await a('/api/state')).status,401);
    assert.equal((await a('/api/login',{data:login,origin:'https://different.example'})).status,403);
    for (const [actor,path] of [[a,'/portal/'],[b,'/portal/ar/']]) {
      const page=await actor(path);
      assert.equal(page.status,200);
      assert.match(page.body,/Synthetic Egypt pilot/);
      assert.match(page.body,/portal\.js/);
      assert.equal((await actor('/portal.css')).status,200);
      const s=await actor('/api/login',{data:login});
      assert.equal(s.status,200);
      assert.equal(s.body.user.role,'admin');
      assert.ok(s.headers.getSetCookie().every(x=>/; Secure/.test(x)&&/; HttpOnly/.test(x)&&!(/Domain=/i.test(x))));
      if (actor===a) liveCookie=s.cookie;
      assert.equal((await actor('/api/workspace-preview/memberships')).status,200);
    }
    assert.equal((await anon('/api/state',{cookie:liveCookie})).status,403);
    assert.equal((await b('/api/state',{cookie:liveCookie})).status,401);
    const d=await a('/api/action',{data:{module:'recruiting',action:'open-role',data:{title:'A fictional role for this reviewer',department:'Operations'}}});
    assert.equal(d.status,200);
    assert.equal(d.body.records.recruiting.some(x=>x.title==='A fictional role for this reviewer'),true);
    assert.equal((await b('/api/state')).body.records.recruiting.some(x=>x.title==='A fictional role for this reviewer'),false);
    for (const path of ['/api/trial','/api/employee-documents','/api/employee-photo','/api/demo-request']) {
      assert.equal((await a(path,{data:{fiction:true}})).status,404);
    }
  } finally {
    await normal.close();
  }
  const restarted=await start();
  try {
    const c=client(restarted.base,aToken);
    assert.equal((await c('/api/state',{cookie:liveCookie})).status,401);
    const fresh=await c('/api/login',{data:login});
    assert.equal(fresh.status,200);
    assert.equal(fresh.body.records.recruiting.some(x=>x.title==='A fictional role for this reviewer'),false);
  } finally { await restarted.close(); }
});
