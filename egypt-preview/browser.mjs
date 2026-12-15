// Local Chromium verification through a test-only simulated Cloudflare Access edge.
// No real token, certificate, user identity or deployment is used.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createPreviewServer, reviewHost } from './runtime.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.ARROW_BROWSER_DRIVER||'playwright');
const helper=process.env.ARROW_CHROMIUM_HELPER
  ? (await import(pathToFileURL(process.env.ARROW_CHROMIUM_HELPER))).default:null;
const {publicKey,privateKey}=await generateKeyPair('RS256');
const k=await exportJWK(publicKey); k.kid='browser-fixture';
const sub='7335d417-61da-459d-899c-0a01c76a2f94';
const issuer='https://synthetic-test.cloudflareaccess.com',audience='c'.repeat(64);
const jwt=await new SignJWT({type:'app',email:'fictional-reviewer@example.test'})
  .setProtectedHeader({alg:'RS256',kid:k.kid}).setSubject(sub).setIssuer(issuer).setAudience(audience)
  .setIssuedAt().setNotBefore('0s').setExpirationTime('5m').sign(privateKey);
const server=createPreviewServer({issuer,audience,reviewerSubjects:[sub]},createLocalJWKSet({keys:[k]}));
const browser=await chromium.launch(helper?{
  executablePath:await helper.executablePath(),
  args:helper.args.filter(x=>!/(disable-web-security|allow-running-insecure-content)/.test(x)),
}:{executablePath:process.env.ARROW_CHROMIUM_BIN||undefined});
server.listen(0,'127.0.0.1'); await once(server,'listening');
const port=server.address().port,origin='https://'+reviewHost;
try{
  for(const locale of ['en','ar']){
    const ctx=await browser.newContext({viewport:{width:locale==='ar'?390:1440,height:844}});
    const page=await ctx.newPage();
    const crashes=[]; page.on('pageerror',e=>crashes.push(e.message));
    // Test-only in-process edge-to-origin hop. The origin still validates every signed request.
    await ctx.route(origin+'/**', async route=>{
      const inbound=route.request(),url=new URL(inbound.url());
      const h=await inbound.allHeaders();
      const headers={host:reviewHost,'cf-access-jwt-assertion':jwt};
      for(const name of ['cookie','origin','content-type']) if(h[name]) headers[name]=h[name];
      const outbound=await new Promise((resolve,reject)=>{
        const q=request({host:'127.0.0.1',port,path:url.pathname+url.search,method:inbound.method(),headers},r=>{
          const parts=[]; r.on('data',c=>parts.push(c)); r.on('error',reject);
          r.on('end',()=>resolve({status:r.statusCode,body:Buffer.concat(parts),headers:Object.fromEntries(
            Object.entries(r.headers).filter(([name])=>!['date','connection','transfer-encoding','keep-alive'].includes(name))
              .map(([name,value])=>[name,Array.isArray(value)?value.join('\n'):String(value)]))}));
        }); q.on('error',reject); q.end(inbound.postDataBuffer()||undefined);
      });
      await route.fulfill(outbound);
    });
    const response=await page.goto(origin+(locale==='ar'?'/portal/ar/':'/portal/'));
    assert.equal(response.status(),200);
    await page.locator('[data-cmd=demo-login]').click();
    await page.locator('main h1').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),locale);
    assert.equal(await page.locator('html').getAttribute('dir'),locale==='ar'?'rtl':'ltr');
    assert.match(await page.locator('main h1').innerText(),locale==='ar'?/نظرة عامة/:/Overview/);
    assert.equal(await page.locator('[data-cmd=preview-workspaces]').count(),1);
    assert.equal(await page.locator('a[data-route=documents]').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(crashes,[]);
    await ctx.close();
  }
  console.log('Protected origin EN/AR Chromium sign-in passed with signed fixture Access tokens.');
}finally{
  await browser.close();
  await new Promise(ok=>server.close(ok));
}
