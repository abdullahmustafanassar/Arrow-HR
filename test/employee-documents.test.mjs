import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {createCore} from '../core.mjs';
import {memoryDocumentBucket,documentLimit} from '../employee-documents.mjs';

test('private PDF fixture: scoped reads, origin, quota, integrity, and fail-closed storage',async()=>{
 const db=new DatabaseSync(':memory:');
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const mem=memoryDocumentBucket();let storageError=false,lastKey='',deleteError=false,pauseRead=null;
 const bucket={...mem,async put(k,data){lastKey=k;if(storageError)throw Error('Synthetic object store failure');await mem.put(k,data);},async delete(k){if(deleteError)throw Error('Synthetic delete failure');await mem.delete(k);},async get(k){const value=await mem.get(k);if(pauseRead)await pauseRead();return value;}};
 const {api,json}=createCore({db,transaction:tx,DEMO:true,documentsBucket:bucket,documentsAllowed:req=>req.headers.host.startsWith('127.0.0.1:')});
 const http=createServer(async(req,res)=>{try{await api(req,res,new URL(req.url,'http://localhost').pathname);}catch(e){json(res,e.status||500,{error:e.status?e.message:'Internal error'});}});
 await new Promise(r=>http.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+http.address().port, url='/api/employee-documents';
 const client=()=>{let cookie='';return async(path,data,over={})=>{
  const binary=Buffer.isBuffer(data), headers={cookie,...(data?{origin:base,'content-type':binary?'application/pdf':'application/json'}:{}),...over};
  const r=await fetch(base+path,{method:data?'POST':'GET',headers,body:binary?data:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;
  return {status:r.status,headers:r.headers,body:r.headers.get('content-type')?.includes('pdf')?Buffer.from(await r.arrayBuffer()):await r.json()};
 }};
 const [a,e,m,b,n]=Array.from({length:5},client);
 const login=(c,email)=>c('/api/login',{email,password:'ArrowHR-Demo!2026',view:'directory'});
 const send=(c,bytes,headers)=>c(url+'?category=contract',bytes,headers);
 const audit=()=>db.prepare("SELECT action FROM audit WHERE module='employee-documents' ORDER BY at").all().map(r=>r.action);
 try{
  assert.equal((await n(url)).status,401);
  for(const [c,email] of [[a,'demo@arrowhr.example'],[e,'employee@arrowhr.example'],[m,'manager@arrowhr.example']])assert.equal((await login(c,email)).status,200);
  assert.equal((await e('/api/session')).body.documentPilot,true);
  const second=await b('/api/trial',{name:'Separate workspace',company:'Fictional B',email:'b@example.test',password:'Second-HR-test!'});
  assert.equal(second.status,201);assert.equal((await b(url)).status,404);
  // Model a second synthetic-only tenant in this isolated test harness.
  db.prepare("UPDATE workspaces SET plan='demo' WHERE id=?").run(second.body.workspace.id);
  const file=(await e(url+'/fixture')).body;assert.match(file.toString(),/fictional test document/);
  assert.equal((await send(e,file,{origin:'https://other.example.test'})).status,403);
  assert.equal((await send(e,file,{'content-type':'text/plain'})).status,415);
  assert.equal((await send(e,Buffer.alloc(documentLimit+1))).status,413);
  assert.equal((await send(e,Buffer.from('%PDF-1.4\nuncleared sample'))).status,422);
  storageError=true;assert.equal((await send(e,file)).status,503);storageError=false;
  assert.equal(db.prepare('SELECT count(*) AS n FROM employee_documents').get().n,0);
  const put=await send(e,file);assert.equal(put.status,201);
  assert.match(lastKey,/^doc-fixtures\/demo\/[a-f0-9-]+\.pdf$/);
  const d=await a(url+'/download?id='+put.body.id);
  assert.equal(d.status,200);assert.deepEqual(d.body,file);assert.match(d.headers.get('content-disposition'),/^attachment/);
  assert.equal(d.headers.get('cache-control'),'private, no-store');
  assert.equal((await e(url)).body.items.length,1);assert.equal((await m(url)).body.items.length,0);
  assert.equal((await m(url+'/download?id='+put.body.id)).status,404);
  assert.deepEqual((await b(url+'?tenant=demo')).body.items,[]);
  assert.equal((await b(url+'/download?id='+put.body.id)).status,404);
  assert.deepEqual(audit(),['upload','download']);
  assert.equal((await a(url)).body.items[0].canDelete,false);
  assert.equal((await e(url)).body.items[0].canDelete,true);
  const remove=url+'/delete?id='+put.body.id;
  assert.equal((await a(remove,{})).status,404);
  assert.equal((await m(remove,{})).status,404);
  assert.equal((await b(remove,{})).status,404);
  assert.equal((await e(remove,{}, {origin:'https://other.example.test'})).status,403);
  let release,started;
  const reading=new Promise(resolve=>started=resolve);
  pauseRead=()=>new Promise(resolve=>{release=resolve;started();});
  const flying=e(url+'/download?id='+put.body.id);
  await reading;
  deleteError=true;
  assert.equal((await e(remove,{})).status,503);
  release();pauseRead=null;
  assert.equal((await flying).status,404);
  assert.deepEqual((await e(url)).body.cleanup,[{id:put.body.id}]);
  assert.deepEqual((await a(url)).body.cleanup,[]);
  assert.deepEqual((await e(url)).body.items,[]);
  assert.equal(db.prepare('SELECT count(*) n FROM employee_documents').get().n,1);
  deleteError=false;
  assert.equal((await e(remove,{})).status,200);
  assert.equal(await mem.get(lastKey),null);
  assert.equal((await e(remove,{})).status,404);
  assert.equal(db.prepare('SELECT count(*) n FROM employee_documents').get().n,0);
  assert.equal(audit().filter(x=>x==='delete-requested').length,1);
  assert.equal(audit().filter(x=>x==='delete-completed').length,1);
  const putAgain=await send(e,file);assert.equal(putAgain.status,201);
  await mem.put(lastKey,Buffer.from('Not the authorised test object.'));
  assert.equal((await a(url+'/download?id='+putAgain.body.id)).status,404);
  assert.equal((await a('/api/action',{module:'users',action:'deactivate',data:{id:'demo-employee'}})).status,200);
  assert.equal((await e(url)).status,401);
  const fill=db.prepare("INSERT INTO employee_documents VALUES ('demo',?,'demo-manager','other',1,'reserved','2026-12-14T12:34:56Z')");
  tx(()=>{for(let i=0;i<74;i++)fill.run('held-'+i);});
  assert.equal((await send(m,file)).status,409);
  assert.equal((await a(url)).body.items.length,1);
 }finally{await new Promise(r=>http.close(r));db.close();}
});

test('quarantine gate clears only an exact clean fixture and denies pending, changed or revoked items',async()=>{
 const db=new DatabaseSync(':memory:');
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const pending=memoryDocumentBucket(), approved=memoryDocumentBucket();
 let key, verdict='clean', during=async()=>{}, approvedWrites=0, scanCalls=0, scannerAborted=false;
 const q={...pending,async put(k,b){key=k;await pending.put(k,b);}};
 const a={...approved,async put(k,b){approvedWrites++;await approved.put(k,b);}};
 const clock=()=>Date.UTC(2026,11,15);
 const {api,json}=createCore({db,transaction:tx,DEMO:true,documentsBucket:a,documentsAllowed:r=>r.headers.host.startsWith('127.0.0.1:'),
  documentsQuarantine:{pending:q,clock,async scan(bytes,{sha256,signal}){
   scanCalls++; assert.equal(signal.aborted,false);
   assert.match(bytes.toString(),/fictional test document/);
   await during();
   if(verdict==='error')throw Error('a scanner-specific private diagnostic');
   if(verdict==='timeout'){await new Promise(resolve=>signal.addEventListener('abort',()=>{scannerAborted=true;resolve();},{once:true}));}
   return {verdict:verdict==='stale'||verdict==='mismatch'?'clean':verdict,sha256:verdict==='mismatch'?'0'.repeat(64):sha256,
    signaturesUpdatedAtMs:verdict==='stale'?clock()-49*60*60*1000:clock()-1000};
  }}
 });
 const http=createServer(async(req,res)=>{try{await api(req,res,new URL(req.url,'http://localhost').pathname);}catch(e){json(res,e.status||500,{error:e.status?e.message:'Internal error'});}});
 await new Promise(r=>http.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+http.address().port, url='/api/employee-documents';
 const client=()=>{let cookie='';return async(path,data)=>{
  const binary=Buffer.isBuffer(data),headers={cookie,...(data?{origin:base,'content-type':binary?'application/pdf':'application/json'}:{})};
  const r=await fetch(base+path,{method:data?'POST':'GET',headers,body:binary?data:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;
  return {status:r.status,body:r.headers.get('content-type')?.includes('pdf')?Buffer.from(await r.arrayBuffer()):await r.json()};
 }};
 const admin=client(), employee=client();
 const get=(id,who=employee)=>who(url+'/download?id='+id);
 const login=(c,email)=>c('/api/login',{email,password:'ArrowHR-Demo!2026',view:'directory'});
 try{
  assert.equal((await login(admin,'demo@arrowhr.example')).status,200);
  assert.equal((await login(employee,'employee@arrowhr.example')).status,200);
  const sample=(await employee(url+'/fixture')).body;
  const send=(b=sample)=>employee(url+'?category=contract',b);
  assert.equal((await send(Buffer.from('%PDF-1.4 fake'))).status,422);
  assert.equal(scanCalls,0);
  let duringId;
  during=async()=>{
   duringId=key.split('/').at(-1).slice(0,-4);
   assert.ok(await pending.get(key)); assert.equal(await approved.get(key.slice('quarantine/'.length)),null);
   assert.equal((await employee(url+'/delete?id='+duringId,{})).status,404);
   assert.equal((await get(duringId)).status,404); assert.equal((await get(duringId,admin)).status,404);
  };
  const ok=await send();assert.equal(ok.status,201);
  assert.equal(duringId,ok.body.id);assert.deepEqual((await get(ok.body.id)).body,sample);
  assert.equal(await pending.get(key),null);
  for(const v of ['infected','inconclusive','mismatch','stale','error','timeout']){
   verdict=v;const rejected=await send();assert.equal(rejected.status,503);
   assert.equal(rejected.body.error,'Storage unavailable; nothing was published.');
   assert.ok(await pending.get(key));assert.equal((await get(duringId,admin)).status,404);
  }
  assert.equal(scannerAborted,true);
  verdict='clean';
  during=async()=>{await pending.put(key,Buffer.alloc(sample.length));};
  assert.equal((await send()).status,503);
  during=async()=>{
   const denied=await admin('/api/action',{module:'users',action:'deactivate',data:{id:'demo-employee'}});
   assert.equal(denied.status,200);
  };
  assert.equal((await send()).status,401);
  assert.equal(approvedWrites,1);
  assert.equal((await admin(url)).body.items.length,1);
  assert.equal(db.prepare("SELECT count(*) n FROM employee_documents WHERE state='reserved'").get().n,8);
 }finally{await new Promise(r=>http.close(r));db.close();}
});
