// Real browser, local workerd and test-only signed Access edge. No external network/deploy.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { startFixture, origin } from './workerd-fixture.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.ARROW_BROWSER_DRIVER||'playwright');
const helper=process.env.ARROW_CHROMIUM_HELPER
  ? (await import(pathToFileURL(process.env.ARROW_CHROMIUM_HELPER))).default:null;
const browser=await chromium.launch(helper?{
  executablePath:await helper.executablePath(),
  args:helper.args.filter(x=>!/(disable-web-security|allow-running-insecure-content)/.test(x)),
}:{executablePath:process.env.ARROW_CHROMIUM_BIN||undefined});
let f;
try{
  f=await startFixture();
  const modules=['employees','salary','attendance','benefits','recruiting','lifecycle','leave','performance','academy','succession','dashboard','engagement'];
  for(const [index,locale] of ['en','ar'].entries()){
    const ctx=await browser.newContext({viewport:{width:locale==='ar'?390:1440,height:844}});
    const page=await ctx.newPage();
    const jwt=await f.reviewerToken(index);
    const crashes=[];page.on('pageerror',e=>crashes.push(e.message));
    await ctx.route(origin+'/**',async route=>{
      const inbound=route.request();
      const h=new Headers(await inbound.allHeaders());
      h.delete('Host'); h.delete('Content-Length'); h.set('Cf-Access-Jwt-Assertion',jwt);
      const payload=inbound.postDataBuffer();
      const r=await f.mf.dispatchFetch(inbound.url(),{method:inbound.method(),headers:h,body:payload??undefined,redirect:'manual'});
      const headers=Object.fromEntries(Array.from(r.headers).filter(([k])=>!['connection','date','content-encoding','content-length','transfer-encoding','set-cookie'].includes(k)));
      if(r.headers.getSetCookie().length)headers['set-cookie']=r.headers.getSetCookie().join('\n');
      await route.fulfill({status:r.status,headers,body:Buffer.from(await r.arrayBuffer())});
    });
    const response=await page.goto(origin+(locale==='ar'?'/portal/ar/':'/portal/'));
    assert.equal(response.status(),200);
    await page.locator('[data-cmd=demo-login]').click();
    await page.locator('main h1').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),locale);
    assert.equal(await page.locator('html').getAttribute('dir'),locale==='ar'?'rtl':'ltr');
    for(const m of modules){
      if(locale==='ar')await page.locator('.hamburger').click();
      await page.locator('nav a[data-route="'+m+'"]').click();
      await page.waitForURL(u=>(u.searchParams.get('module')||'dashboard')===m,{timeout:5000});
      await page.locator('nav a[data-route="'+m+'"][aria-current=page]').waitFor({state:'attached'});
      assert.match(await page.locator('main h1').first().innerText(),locale==='ar'?/[\u0600-\u06ff]/:/[A-Za-z]/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),m+'/'+locale+' overflow');
    }
    assert.equal(await page.locator('a[data-route=documents]').count(),0);
    assert.deepEqual(crashes,[]);
    await ctx.close();
  }
  console.log('24 protected workerd/Chromium module navigation checks passed (English desktop and Arabic mobile).');
}finally{
  await browser.close();
  await f?.dispose();
}
