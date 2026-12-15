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
const protectedContext=async(index,locale)=>{
    const ctx=await browser.newContext({viewport:{width:locale==='ar'?390:1440,height:844}});
    const jwt=await f.reviewerToken(index);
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
    return ctx;
};
try{
  f=await startFixture();
  const modules=['employees','salary','attendance','benefits','recruiting','lifecycle','leave','performance','academy','succession','dashboard','engagement'];
  for(const [index,locale] of ['en','ar'].entries()){
    const ctx=await protectedContext(index,locale);
    const page=await ctx.newPage();
    const crashes=[];page.on('pageerror',e=>crashes.push(e.message));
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
  const loginAcademy=async(username,locale)=>{
    const ctx=await protectedContext(0,locale);
    const page=await ctx.newPage();
    const path=locale==='ar'?'/portal/ar/':'/portal/';
    const opened=await page.goto(origin+path+'?module=academy');
    assert.equal(opened.status(),200);
    await page.locator('input[type=email]').fill(username+'@arrowhr.example');
    await page.locator('input[type=password]').fill('ArrowHR-Demo!2026');
    await page.locator('input[type=password]').press('Enter');
    await page.locator('aside.rail').waitFor({state:'attached'});
    return {ctx,page};
  };
  const {ctx:hrContext,page:hr}=await loginAcademy('demo','en');
  const course='Fictional protected Cairo training';
  const instructions='Read the example and explain the fictional procedure.';
  const evidence='أكملت مراجعة الإجراء الوهمي.';
  await hr.getByRole('button',{name:'Add course',exact:true}).click();
  const modal=hr.getByRole('dialog');
  await modal.getByLabel('Course title').fill(course);
  await modal.getByLabel('Course instructions (plain text)',{exact:true}).fill(instructions);
  await modal.locator('select[name=status]').selectOption('active');
  await modal.getByRole('button',{name:'Save',exact:true}).click();
  await modal.waitFor({state:'hidden'});
  await hr.locator('select[name=courseId]').selectOption({label:course});
  await hr.locator('select[name=employeeId]').selectOption({label:'Maya Faris'});
  await hr.getByRole('button',{name:'Assign course',exact:true}).click();
  await hr.getByText('Assigned',{exact:true}).waitFor();

  const {ctx:learnerContext,page:learner}=await loginAcademy('employee','ar');
  assert.equal(await learner.locator('html').getAttribute('dir'),'rtl');
  assert.ok(await learner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await learner.getByText(instructions).count(),0);
  await learner.getByRole('button',{name:'فتح الدورة',exact:true}).click();
  await learner.getByText(instructions).waitFor();
  await learner.getByLabel('ما الذي أكملته؟ استخدم النص فقط.',{exact:true}).fill(evidence);
  await learner.getByRole('button',{name:'إرسال إثبات الإكمال',exact:true}).click();
  await learner.getByText('تم تقديم إثبات الإكمال',{exact:true}).waitFor();

  await hr.reload();
  await hr.getByText(evidence).waitFor();
  await hr.getByRole('button',{name:'Verify completion',exact:true}).click();
  await hr.getByText('Completion verified',{exact:true}).waitFor();
  await learner.reload();
  await learner.getByText('تم التحقق من الإكمال',{exact:true}).waitFor();
  assert.equal(await learner.getByRole('button',{name:'تأكيد الإكمال',exact:true}).count(),0);
  await hrContext.close(); await learnerContext.close();
  console.log('Protected workerd/Chromium: English HR assigned and verified, Arabic mobile learner opened, submitted and saw persisted completion.');
  const openBenefits = async (username, locale) => {
    const ctx = await protectedContext(0, locale);
    const page = await ctx.newPage();
    await page.goto(origin+(locale==='ar'?'/portal/ar/':'/portal/')+'?module=benefits');
    await page.locator('input[type=email]').fill(username+'@arrowhr.example');
    await page.locator('input[type=password]').fill('ArrowHR-Demo!2026');
    await page.locator('input[type=password]').press('Enter');
    await page.locator('main h1').waitFor();
    return {ctx,page};
  };
  const [benefitsHR, benefitsEmployee] = await Promise.all([
    openBenefits('demo','en'), openBenefits('employee','ar'),
  ]);
  try {
    const form = benefitsHR.page.locator('form[data-workforce-action="open-plan"]');
    const plan = 'Fictional protected Cairo wellness benefit';
    await form.locator('[name=title]').fill(plan);
    await form.locator('[name=start]').fill('2020-01-01');
    await form.locator('[name=end]').fill('2098-12-31');
    await form.locator('[name=description]').fill('Fictional coverage example only.');
    await form.getByRole('button',{name:'Open benefit plan'}).click();
    const tile = page => page.locator('article.tile').filter({ has: page.getByRole('heading',{name:plan,exact:true}) });
    await tile(benefitsHR.page).waitFor();
    await benefitsEmployee.page.reload();
    assert.equal(await benefitsEmployee.page.locator('html').getAttribute('dir'),'rtl');
    await tile(benefitsEmployee.page).getByRole('button',{ name:'طلب التسجيل' }).click();
    await tile(benefitsEmployee.page).getByText('تم الطلب',{exact:true}).waitFor();
    await benefitsHR.page.reload();
    await tile(benefitsHR.page).getByRole('button',{name:'Enroll',exact:true}).click();
    await tile(benefitsHR.page).getByText('Enrolled',{exact:true}).waitFor();
    await benefitsEmployee.page.reload();
    await tile(benefitsEmployee.page).getByText('تم التسجيل',{exact:true}).waitFor();
    assert.ok(await benefitsEmployee.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('Protected workerd/Chromium: English HR opened and approved a fictional benefit; Arabic mobile employee requested and saw persisted enrollment.');
  } finally {
    await benefitsHR.ctx.close();
    await benefitsEmployee.ctx.close();
  }
}finally{
  await browser.close();
  await f?.dispose();
}
