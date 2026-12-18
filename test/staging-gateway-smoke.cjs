'use strict';
// Exercises the built Worker against disposable bindings; no production requests.
const {Miniflare,convertV4MiniflareOptions}=require(process.env.MINIFLARE_MODULE||'miniflare');
const {randomBytes,createHash}=require('node:crypto');
const {resolve,dirname,basename}=require('node:path');
const assert=require('node:assert/strict');
const stage='https://arrow-hr-dropzone-stage.arrow-solutions-eg.workers.dev';
const key=randomBytes(32).toString('hex');
const hash=s=>createHash('sha256').update(s).digest('hex');
const invite=randomBytes(24).toString('hex');
const root=resolve(__dirname,'../public'), bundle=resolve(process.argv[2]);
process.chdir(dirname(bundle));
const mf=new Miniflare(convertV4MiniflareOptions({
 host:'127.0.0.1',port:0,modules:true,scriptPath:basename(bundle),compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
 assets:{directory:root,binding:'ASSETS',assetConfig:{html_handling:'none'},routerConfig:{has_user_worker:true},run_worker_first:true},
 bindings:{HR_DOCUMENTS_LIVE:'1',HR_STAGE_ACCESS_SHA256:hash(key),HR_STAGE_ACCESS_UNTIL:new Date(Date.now()+60_000).toISOString(),HR_PILOT_INVITE_HASHES:hash(invite)},
 r2Buckets:{HR_DOCUMENTS_PRIVATE:'disposable-private-stage'},durableObjects:{HR_PILOT:{className:'HrPilotStore',useSQLite:true}}
}));
(async()=>{try{
 const yes={Authorization:'Bearer '+key};
 for(const p of ['/portal/','/portal/ar/','/portal-dropzone.js','/api/session','/api/employee-documents']){
  const r=await mf.dispatchFetch(stage+p);assert.equal(r.status,404,p);assert.equal(r.headers.get('Cache-Control'),'private, no-store');}
 assert.equal((await mf.dispatchFetch('https://hr.arrowsolutions-eg.com/portal/',{headers:yes})).status,404);
 assert.equal((await mf.dispatchFetch(stage+'/api/demo-request',{headers:yes})).status,404);
 assert.equal((await mf.dispatchFetch(stage+'/api/session',{method:'POST',headers:{...yes,Origin:'https://cross-origin.invalid'}})).status,403);
 for(const p of ['/portal/','/portal/ar/','/portal-dropzone.js','/api/session'])assert.equal((await mf.dispatchFetch(stage+p,{headers:yes})).status,200,p);
 assert.equal((await mf.dispatchFetch(stage+'/api/employee-documents',{headers:yes})).status,401);
 const signup=await mf.dispatchFetch(stage+'/api/trial',{method:'POST',headers:{...yes,Origin:stage,'Content-Type':'application/json'},body:JSON.stringify({invite,company:'Fictional Hosted Stage',name:'Synthetic Owner',email:'qa@example.test',password:'Synthetic-HR!36-pilot'})});
 assert.equal(signup.status,201,await signup.clone().text());
 const cookie=signup.headers.getSetCookie().map(x=>x.split(';',1)[0]).join('; ');
 assert.match(cookie,/=/);
 const signed={...yes,Cookie:cookie,Origin:stage};
 const uploadPath='/api/employee-documents';
 const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
 const uploaded=await mf.dispatchFetch(stage+uploadPath+'?filename=file.pdf&category=other',{method:'POST',headers:{...signed,'Content-Type':'application/pdf'},body:pdf});
 assert.equal(uploaded.status,201,await uploaded.clone().text());
 const out=await uploaded.json(); const docID=out.document?.id??out.id;assert.ok(docID);
 const response=await mf.dispatchFetch(stage+uploadPath+'/download?id='+docID,{headers:signed});assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),pdf);
 const del=await mf.dispatchFetch(stage+uploadPath+'/delete?id='+docID,{method:'POST',headers:signed});assert.equal(del.ok,true);
 assert.equal((await (await mf.getR2Bucket('HR_DOCUMENTS_PRIVATE')).list()).objects.length,0);
 console.log('Staging gateway isolated; authenticated synthetic PDF upload/download/delete passed and R2 is empty.');
}finally{await mf.dispose()}})().catch(e=>{console.error(e);process.exitCode=1;});
