const {Miniflare,convertV4MiniflareOptions}=require(process.env.MINIFLARE_MODULE||'miniflare');
const {createHash}=require('node:crypto');
const {resolve,dirname,basename}=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const base='https://hr.arrowsolutions-eg.com',p='/api/employee-documents';
 const file=resolve(process.argv[2]);process.chdir(dirname(file));
 const pwd='Synthetic-HR!36-pilot',invites=['synthetic-hosted-one','synthetic-hosted-two'];
 const mf=new Miniflare(convertV4MiniflareOptions({
  host:'127.0.0.1',port:0,modules:true,scriptPath:basename(file),
  compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
  bindings:{HR_DOCUMENTS_LIVE:'1',HR_PILOT_INVITE_HASHES:invites.map(s=>createHash('sha256').update(s).digest('hex')).join(',')},
  r2Buckets:{HR_DOCUMENTS_PRIVATE:'local-hosted-documents-test'},
  durableObjects:{HR_PILOT:{className:'HrPilotStore',useSQLite:true}}
 }));
 try{
  const response=async(url,opts,status)=>{
   const r=await mf.dispatchFetch(url,opts);
   assert.equal(r.status,status,await r.clone().text());return r;
  };
  const req=(path,opts,status)=>response(base+path,opts,status);
  const who=async (n)=>{
   const reg=await req('/api/trial',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},
    body:JSON.stringify({name:'Synthetic Reviewer',company:'Fictional workspace '+n,email:'hosted'+n+'@example.test',password:pwd,invite:invites[n]})},201);
   return reg.headers.get('set-cookie').split(';')[0];
  };
  const owner=await who(0), outsider=await who(1);
  const uploader=(data,name,mime,origin=base)=>({method:'POST',headers:{Cookie:owner,Origin:origin,'Content-Type':mime},body:data});
  const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8//8/AwMDEwMDAwMDAwAkBgMB/DXemwAAAABJRU5ErkJggg==','base64');
  await req(p,null,401);
  await response('http://hr.arrowsolutions-eg.com'+p,{headers:{Cookie:owner}},404);
  await response('https://preview.example.test'+p,{headers:{Cookie:owner}},404);
  await req(p+'/fixture',{headers:{Cookie:owner}},404);
  const upload=(bytes,file,mime,code,origin)=>req(p+'?category=other&filename='+file,uploader(bytes,file,mime,origin),code);
  await upload(png,'file.pdf','application/pdf',415);
  await upload(pdf,'original-name.pdf','application/pdf',415);
  await upload(pdf,'file.pdf','application/pdf',403,'https://preview.example.test');
  const store=await mf.getR2Bucket('HR_DOCUMENTS_PRIVATE');
  for(const [bytes,file,mime] of [[pdf,'file.pdf','application/pdf'],[png,'file.png','image/png']]){
   const {id}=await (await upload(bytes,file,mime,201)).json();
   const {objects}=await store.list();assert.equal(objects.length,1);assert.match(objects[0].key,/^employee-private\/v1\//);
   assert.deepEqual(Buffer.from(await store.get(objects[0].key).then(f=>f.arrayBuffer())),bytes);
   assert.equal((await (await req(p,{headers:{Cookie:outsider}},200)).json()).items.length,0);
   const download=p+'/download?id='+id;
   await req(download,{headers:{Cookie:outsider}},404);
   const item=await req(download,{headers:{Cookie:owner}},200);
   assert.match(item.headers.get('content-disposition'),/^attachment;/);
   assert.equal(item.headers.get('content-type'),mime);
   assert.equal(item.headers.get('x-content-type-options'),'nosniff');
   assert.deepEqual(Buffer.from(await item.arrayBuffer()),bytes);
   await req(p+'/delete?id='+id,{method:'POST',headers:{Cookie:owner,Origin:base}},200);
   await req(download,{headers:{Cookie:owner}},404);
   assert.equal((await store.list()).objects.length,0);
  }
  console.log('Native Worker, SQLite Durable Object and private R2: invite-only hosted path, host and role isolation, verified bytes and clean deletion passed.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
