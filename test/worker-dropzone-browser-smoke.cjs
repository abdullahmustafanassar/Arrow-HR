/* Local only: browser -> actual Worker -> disposable SQLite Durable Object and R2.
 * Usage: node test/worker-dropzone-browser-smoke.cjs <wrangler dry-run bundle>
 * No traffic to the production origin: all browser requests are fulfilled by Miniflare.
 */
'use strict';
const {Miniflare,convertV4MiniflareOptions}=require(process.env.MINIFLARE_MODULE||'miniflare');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {createHash}=require('node:crypto');
const {resolve,dirname,basename}=require('node:path');
const assert=require('node:assert/strict');
const canonical='https://hr.arrowsolutions-eg.com', path='/api/employee-documents';
const invites=['fictional-browser-owner','fictional-browser-outsider'];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8//8/AwMDEwMDAwMDAwAkBgMB/DXemwAAAABJRU5ErkJggg==','base64');
const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const publicRoot=resolve(__dirname,'../public');
(async()=>{
 const bundle=resolve(process.argv[2]);process.chdir(dirname(bundle));
 const mf=new Miniflare(convertV4MiniflareOptions({
  host:'127.0.0.1',port:0,modules:true,scriptPath:basename(bundle),
  compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
  assets:{directory:publicRoot,binding:'ASSETS',assetConfig:{html_handling:'none'},routerConfig:{has_user_worker:true},run_worker_first:true},
  bindings:{HR_DOCUMENTS_LIVE:'1',HR_PILOT_INVITE_HASHES:invites.map(s=>createHash('sha256').update(s).digest('hex')).join(',')},
  r2Buckets:{HR_DOCUMENTS_PRIVATE:'local-dropzone-browser-test'},
  durableObjects:{HR_PILOT:{className:'HrPilotStore',useSQLite:true}}
 }));
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--disable-background-networking']});
  const attempts=[],errors=[],unexpected=[];
  async function makeContext(viewport){
   const context=await browser.newContext({viewport,serviceWorkers:'block'});
   await context.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url());
    if(url.origin!==canonical){unexpected.push(url.origin);return route.abort();}
    const method=r.method(),body=r.postDataBuffer();
    // Browser state is real (including secure session cookies, same-origin requests and CSP).
    const headers=await r.allHeaders();
    const response=await mf.dispatchFetch(url.href,{method,headers,...(body?{body}:{})});
    if(process.env.DEBUG_HOSTED_UPLOAD)console.log(method,url.pathname,response.status,response.headers.get('content-type'));
    if(method==='POST'&&url.pathname===path)attempts.push({filename:url.searchParams.get('filename'),status:response.status});
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   return {context,page};
  }
  async function join(page,n,locale='en'){
   const arabic=locale==='ar';
   await page.goto(canonical+(arabic?'/portal/ar/':'/portal/')+'?trial=1&module=documents');
   await page.locator('#auth-form input[name=invite]').fill(invites[n],{timeout:8000}).catch(async e=>{console.error(errors, (await page.locator('body').innerText()).slice(0,500));throw e;});
   await page.locator('#auth-form input[name=company]').fill('Fictional workspace '+n);
   await page.locator('#auth-form input[name=name]').fill('Synthetic reviewer '+n);
   await page.locator('#auth-form input[name=email]').fill('dropzone-fixture'+n+'@example.test');
   await page.locator('#auth-form input[name=password]').fill('Synthetic-HR!36-pilot');
   await page.locator('#auth-form button[type=submit]').click();
   // Signup can select the default module; open the user's real document route explicitly.
   await page.waitForFunction(()=>!document.querySelector('#auth-form'));
   await page.goto(canonical+(arabic?'/portal/ar/':'/portal/')+'?module=documents');
   await page.locator('[data-enhanced=true]').waitFor();
  }
  async function drop(page,items){
   const data=await page.evaluateHandle(list=>{const x=new DataTransfer();for(const item of list)x.items.add(new File([new Uint8Array(item.bytes)],item.name,{type:item.mimeType}));return x;},items.map(x=>({...x,bytes:[...x.buffer]})));
   await page.locator('[data-upload-picker]').dispatchEvent('drop',{dataTransfer:data});
   await data.dispose();
  }
  const {context,page}=await makeContext({width:1120,height:850});await join(page,0);
  const httpsCookie=(await context.cookies()).find(c=>c.httpOnly&&c.secure);assert.ok(httpsCookie,'private secure session cookie');
  const aliceRoute=page.locator('#document-upload input[type=file]');
  const jpeg=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=2;return c.toDataURL('image/jpeg').split(',')[1];}),'base64');
  const files=[{name:'demo.pdf',mimeType:'application/pdf',buffer:pdf},
   {name:'<!private demo>.png',mimeType:'image/png',buffer:png},{name:'sample1.jpg',mimeType:'image/jpeg',buffer:jpeg},
   {name:'sample2.jpeg',mimeType:'image/jpeg',buffer:jpeg}];
  assert.equal(await aliceRoute.getAttribute('multiple'),'');
  await drop(page,[...files,files[0],files[1]]);
  await page.getByText('Choose up to five files.',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-upload-list] li').count(),0);
  await drop(page,[...files,{name:'not-a-real-pdf.pdf',mimeType:'application/pdf',buffer:png}]);
  assert.equal(await page.locator('[data-upload-list] li').count(),5);
  assert.equal(attempts.length,0);
  await page.getByRole('button',{name:'Upload document',exact:true}).click();
  await page.getByText('4 uploaded, 1 wrong file type, 0 not uploaded.',{exact:true}).waitFor();
  assert.deepEqual(attempts,[{filename:'file.pdf',status:201},{filename:'file.png',status:201},{filename:'file.jpg',status:201},{filename:'file.jpeg',status:201},{filename:'file.pdf',status:415}]);
  assert.equal(await page.locator('[data-upload-list] li').count(),0);
  const store=await mf.getR2Bucket('HR_DOCUMENTS_PRIVATE');
  assert.equal((await store.list()).objects.length,4);
  const links=await page.getByRole('link',{name:'Download file',exact:true}).evaluateAll(a=>a.map(x=>x.getAttribute('href')));
  assert.equal(links.length,4);
  const get=async(p,url)=>p.evaluate(async u=>{const r=await fetch(u);return {status:r.status,type:r.headers.get('content-type'),disposition:r.headers.get('content-disposition'),body:[...new Uint8Array(await r.arrayBuffer())]};},url);
  const {page:outsider}=await makeContext({width:390,height:820});await join(outsider,1,'ar');
  assert.equal(await outsider.locator('html').getAttribute('dir'),'rtl');
  await outsider.getByText('لم تُرفع ملفات بعد.').waitFor();
  const {page:signedOut}=await makeContext({width:390,height:820});await signedOut.goto(canonical+'/portal/');
  for(const link of links){
   const f=await get(page,link);assert.equal(f.status,200);assert.match(f.disposition,/^attachment;/);
   assert.ok(files.some(x=>x.mimeType===f.type&&x.buffer.equals(Buffer.from(f.body))));
   assert.equal((await get(outsider,link)).status,404);
   assert.equal((await get(signedOut,link)).status,401);
  }
  for(let remaining=4;remaining>0;remaining--){
   await page.waitForFunction(n=>document.querySelectorAll('#document-results li').length===n,remaining);
   page.once('dialog',d=>d.accept());
   await page.getByRole('button',{name:'Delete file',exact:true}).first().click();
  }
  await page.getByText('No files uploaded yet.',{exact:true}).waitFor();
  assert.equal((await store.list()).objects.length,0);
  for(const link of links)assert.equal((await get(page,link)).status,404);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('Hosted-shape Chromium: Dropzone 5-file cap; batch PDF/PNG/JPG/JPEG and byte mismatch; sanitized filenames; owner-only download; signed-out and cross-workspace denial; private storage empty after cleanup.');
 }finally{await browser?.close();await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
