const {Miniflare,convertV4MiniflareOptions}=require(process.env.MINIFLARE_MODULE||'miniflare');
const {resolve,dirname,basename}=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const adapter=pathToFileURL(resolve(__dirname,'../fixture-r2-store.mjs')).href;
(async()=>{
 if(!process.argv[2])throw Error('Pass the path to cloudflare.js from the Wrangler dry-run bundle.');
 const entry=resolve(process.argv[2]);process.chdir(dirname(entry));
 const mf=new Miniflare(convertV4MiniflareOptions({
  host:'127.0.0.1',port:0,modules:true,scriptPath:basename(entry),
  compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
  bindings:{HR_DOCUMENTS_FIXTURE:'1',HR_DOCUMENTS_FIXTURE_QUARANTINE:'1'},
  r2Buckets:{HR_DOCUMENTS_BUCKET:'test-private-bucket',HR_DOCUMENTS_PENDING_BUCKET:'test-quarantine-bucket'},
  durableObjects:{HR_PILOT:{className:'HrPilotStore',useSQLite:true}}
 }));
 try{
  const base='http://127.0.0.1', prefix='/api/employee-documents';
  let headers={'Content-Type':'application/json',Origin:base};
  const a=await mf.dispatchFetch(base+'/api/login',{method:'POST',headers,body:JSON.stringify({email:'employee@arrowhr.example',password:'ArrowHR-Demo!2026',view:'directory'})});
  assert.equal(a.status,200,await a.text());
  const cookie=a.headers.get('set-cookie').split(';')[0];
  const fixture=await mf.dispatchFetch(base+prefix+'/fixture',{headers:{Cookie:cookie}});
  assert.equal(fixture.status,200,await fixture.clone().text());
  const bytes=Buffer.from(await fixture.arrayBuffer());
  const up=await mf.dispatchFetch(base+prefix+'?category=contract',{method:'POST',headers:{'Content-Type':'application/pdf',Origin:base,Cookie:cookie},body:bytes});
  assert.equal(up.status,201,await up.clone().text());
  const created=await up.json();
  const native=await mf.getR2Bucket('HR_DOCUMENTS_BUCKET');
  const quarantine=await mf.getR2Bucket('HR_DOCUMENTS_PENDING_BUCKET');
  const actual=await native.get('doc-fixtures/demo/'+created.id+'.pdf');
  assert.deepEqual(Buffer.from(await actual.arrayBuffer()),bytes);
  assert.equal((await quarantine.list()).objects.length,0);
  assert.equal((await native.list()).objects.length,1);
  const firstKey='doc-fixtures/demo/'+created.id+'.pdf';
  const reservedKey='quarantine/'+firstKey;
  const foreign=Buffer.from('A separate synthetic marker, not a fixture upload.');
  await quarantine.put(reservedKey,foreign);
  assert.deepEqual(Buffer.from(await native.get(firstKey).then(i=>i.arrayBuffer())),bytes);
  assert.equal(await native.get(reservedKey),null);
  assert.deepEqual(Buffer.from(await quarantine.get(reservedKey).then(i=>i.arrayBuffer())),foreign);
  const {fixtureR2Store}=await import(adapter);
  const store=fixtureR2Store(native);
  const before=(await native.head(firstKey)).version;
  await store.put(firstKey,bytes);
  assert.equal((await native.head(firstKey)).version,before);
  await assert.rejects(store.put(firstKey,foreign),/cannot be replaced/);
  assert.throws(()=>store.delete(reservedKey),/Invalid fixture storage key/);
  assert.deepEqual(Buffer.from(await native.get(firstKey).then(i=>i.arrayBuffer())),bytes);
  const path=prefix+'/download?id='+created.id;
  const down=await mf.dispatchFetch(base+path,{headers:{Cookie:cookie}});
  assert.equal(down.status,200);assert.deepEqual(Buffer.from(await down.arrayBuffer()),bytes);
  assert.equal((await mf.dispatchFetch(base+path)).status,401);
  assert.equal((await mf.dispatchFetch('https://hr.arrowsolutions-eg.com'+prefix,{headers:{Cookie:cookie}})).status,404);
  const remove=prefix+'/delete?id='+created.id;
  assert.equal((await mf.dispatchFetch(base+remove,{method:'POST',headers:{Cookie:cookie,Origin:base}})).status,200);
  assert.equal((await mf.dispatchFetch(base+path,{headers:{Cookie:cookie}})).status,404);
  assert.equal(await native.get(firstKey),null);
  assert.deepEqual(Buffer.from(await quarantine.get(reservedKey).then(i=>i.arrayBuffer())),foreign);
  assert.equal((await mf.dispatchFetch('https://hr.arrowsolutions-eg.com'+remove,{method:'POST',headers:{Cookie:cookie}})).status,404);
  console.log('Worker + Durable Object + local R2 binding: two private R2 stores, synthetic promotion, owner deletion, isolated writes, and access gates passed.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1})
