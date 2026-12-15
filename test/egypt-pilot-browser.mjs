// Optional real browser verification; runtime dependencies intentionally not added to the app.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARROW_BROWSER_DRIVER || 'playwright');
const binary = process.env.ARROW_CHROMIUM_HELPER
  ? (await import(pathToFileURL(process.env.ARROW_CHROMIUM_HELPER))).default : null;
Object.assign(process.env, {
  ARROW_HR_DB: ':memory:', ARROW_HR_DEMO: '1', ARROW_HR_BIND: '127.0.0.1',
  ARROW_HR_WORKSPACE_SWITCH_FIXTURE: '1', ARROW_HR_DOCUMENTS_FIXTURE: '0',
});
delete process.env.ARROW_HR_ORIGIN;
const { server } = await import('../server.mjs');
const browser = await chromium.launch(binary ? {
  executablePath: await binary.executablePath(),
  args: binary.args.filter(x => !/(disable-web-security|allow-running-insecure-content)/.test(x)),
} : { executablePath: process.env.ARROW_CHROMIUM_BIN || undefined });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const modules = ['employees', 'salary', 'attendance', 'benefits', 'recruiting',
  'lifecycle', 'leave', 'performance', 'academy', 'succession', 'dashboard', 'engagement'];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 930 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const crashes = [];
  page.on('pageerror', e => crashes.push(e.message));
  const portal = await page.goto(base + '/portal/');
  assert.equal(portal.status(), 200);
  assert.match(portal.headers()['x-robots-tag'], /noindex/);
  assert.equal((await context.request.get(base + '/api/state')).status(), 401);
  await page.locator('[data-cmd=demo-login]').click();
  await page.locator('main h1').waitFor();
  for (const lang of ['en', 'ar']) {
    if (lang === 'ar') {
      await page.locator('a.portal-lang').click();
      await page.waitForURL(/\/portal\/ar\/\?module=engagement$/);
      await page.setViewportSize({ width: 390, height: 844 });
    }
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    assert.equal(await page.locator('html').getAttribute('dir'), lang === 'ar' ? 'rtl' : 'ltr');
    for (const module of modules) {
      if (lang === 'ar') await page.locator('.hamburger').click();
      await page.locator('nav a[data-route="' + module + '"]').click();
      await page.waitForURL(url => (url.searchParams.get('module') || 'dashboard') === module, { timeout: 5000 });
      await page.locator('nav a[data-route="' + module + '"][aria-current=page]').waitFor({ state:'attached' });
      const heading = (await page.locator('main h1').first().innerText()).trim();
      assert.ok(lang === 'ar' ? /[\u0600-\u06FF]/.test(heading) : /[A-Za-z]/.test(heading), module + ' / ' + lang);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), module + ' / ' + lang + ' horizontal overflow');
    }
  }
  assert.deepEqual(crashes, []);
  console.log('24 signed-in module navigation checks passed (12 English desktop, 12 Arabic mobile); anonymous API denied.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
