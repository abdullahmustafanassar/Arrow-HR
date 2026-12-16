import {classifyEmployeeDocument} from './employee-document-mime.mjs';
import {Buffer} from 'node:buffer';
import {sha256 as digest,makeQuarantine} from './document-quarantine.mjs';

export const documentLimit=128*1024;
export const hostedDocumentLimit=2*1024*1024;
const types=['contract','certificate','other'];
function samplePdf(){
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 480 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const text='BT /F1 18 Tf 25 120 Td (Arrow HR - fictional test document) Tj ET\n';
 objs.push('<< /Length '+text.length+' >>\nstream\n'+text+'endstream');
 let pdf='%PDF-1.4\n';const offsets=[];
 for(const [i,o] of objs.entries()){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';}
 const xref=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(pdf);
}
const fixture=samplePdf(),fixtureHash=digest(fixture);
// Test double for the built-in fixture only. This is not a malware scanner.
export function fixtureScan(bytes,{sha256,signal}){
 const match=!signal.aborted&&bytes.length===fixture.length&&digest(bytes)===fixtureHash&&sha256===fixtureHash;
 return {verdict:match?'clean':'inconclusive',sha256,signaturesUpdatedAtMs:Date.now()};
}

export const documentSchema=`
CREATE TABLE IF NOT EXISTS employee_documents (
 tenant TEXT NOT NULL, id TEXT NOT NULL, owner TEXT NOT NULL, category TEXT NOT NULL,
 bytes INTEGER NOT NULL CHECK(bytes>0), state TEXT NOT NULL CHECK(state IN ('reserved','ready')),
 created TEXT NOT NULL, PRIMARY KEY(tenant,id)
);
CREATE TABLE IF NOT EXISTS employee_document_cleanup (
 tenant TEXT NOT NULL,id TEXT NOT NULL,owner TEXT NOT NULL,PRIMARY KEY(tenant,id)
);
CREATE TABLE IF NOT EXISTS employee_document_format (
 tenant TEXT NOT NULL, id TEXT NOT NULL, mime TEXT NOT NULL, extension TEXT NOT NULL, digest TEXT NOT NULL,
 PRIMARY KEY(tenant,id), FOREIGN KEY(tenant,id) REFERENCES employee_documents(tenant,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS employee_document_usage (operation TEXT PRIMARY KEY, attempts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS employee_document_cleanup_owner ON employee_document_cleanup(tenant,owner);
CREATE INDEX IF NOT EXISTS employee_documents_list ON employee_documents(tenant,owner,created DESC,id DESC) WHERE state='ready';
CREATE INDEX IF NOT EXISTS employee_documents_workspace ON employee_documents(tenant,created DESC,id DESC) WHERE state='ready';
`;
export const memoryDocumentBucket=()=>{
 const data=new Map();
 return {async put(key,bytes){data.set(key,Buffer.from(bytes));},async get(key){const b=data.get(key);return b?{size:b.length,arrayBuffer:async()=>Uint8Array.from(b).buffer}:null;},async delete(key){data.delete(key);}};
};
export function makeDocumentPilot({bucket,quarantine,all,one,run,tx,fail,now,id,json,allowed,mimeFixture=false,hosted=false}){
 if(hosted&&(!mimeFixture||quarantine))throw Error('Invalid hosted document configuration.');
 if(mimeFixture&&quarantine)throw new Error('Choose a single local document mode.');
 const staged=quarantine?makeQuarantine({...quarantine,approved:bucket}):null;
 const totalCap=(hosted?128:5)*1024*1024,tenantCap=(hosted?16:1)*1024*1024,maxRecords=300,maxTenantRecords=75;
 // Durable lifetime budget, separate from account-level limits. It never resets on deletion or restart.
 const budget=(operation,cap)=>{
  if(!hosted)return;
  const count=one('SELECT attempts FROM employee_document_usage WHERE operation=?',operation)?.attempts??0;
  if(count>=cap)fail('Hosted document usage limit reached.',429);
  run('INSERT INTO employee_document_usage VALUES(?,1) ON CONFLICT(operation) DO UPDATE SET attempts=attempts+1',operation);
 };
 const canUse=(req,u,w)=>!!bucket&&(hosted?w?.plan==='trial':w?.plan==='demo')&&Boolean(u?.employee_id)&&allowed(req);
 const audit=(u,what,target)=>run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',u.tenant,id(),u.id,'employee-documents',what,target,now());
 // Keys never contain a filename, category, personal identifier or an untrusted pathname.
 const keyOf=r=>hosted?'employee-private/v1/'+r.tenant+'/'+r.id:mimeFixture?'doc-format-fixtures/'+r.tenant+'/'+r.id:'doc-fixtures/'+r.tenant+'/'+r.id+'.pdf';
 const info=({id,category,bytes,created})=>({id,category,bytes,created});
 const docId=query=>{const x=query.get('id');if(!x||!/^[a-f0-9-]{36}$/.test(x))fail('Document not found.',404);return x;};
 function attachment(res,b,name,mime='application/pdf'){
  res.setHeader('Content-Type',mime);
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Disposition','attachment; filename="'+name+'"');
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.writeHead(200,{'Content-Length':b.length});return res.end(b);
 }
 return {canUse,async handle({req,res,u,w,path,query,session,expectedOrigin,rate}){
  if(!bucket||!allowed(req))fail('Not found.',404);
  if(!u)fail('Sign in to continue.',401);
  if(!canUse(req,u,w))fail('Not found.',404);
  const recheck=()=>{
   const [fresh,space]=session();
   if(fresh?.id!==u.id||fresh?.tenant!==u.tenant||!canUse(req,fresh,space))fail('Sign in to continue.',401);
   return fresh;
  };
  if(req.method==='GET'){
   if(path==='/api/employee-documents'){
    const family=!hosted&&u.role==='admin'?all("SELECT * FROM employee_documents WHERE tenant=? AND state='ready' ORDER BY created DESC,id DESC LIMIT 75",u.tenant):
     all("SELECT * FROM employee_documents WHERE tenant=? AND owner=? AND state='ready' ORDER BY created DESC,id DESC LIMIT 75",u.tenant,u.id);
    const cleanup=all("SELECT id FROM employee_document_cleanup WHERE tenant=? AND owner=? LIMIT 75",u.tenant,u.id);
    return json(res,200,{items:family.map(r=>({...info(r),canDelete:r.owner===u.id})),cleanup,mode:hosted?'private-pilot':mimeFixture?'format-fixtures':'fictional-only'});
   }
   if(!hosted&&path==='/api/employee-documents/fixture')return attachment(res,fixture,'arrow-hr-fictional-example.pdf');
   if(path==='/api/employee-documents/download'){
    rate(req,'document-download',75);
    const x=docId(query);
    const row=one("SELECT * FROM employee_documents WHERE tenant=? AND id=? AND state='ready'",u.tenant,x);
    if(!row||(row.owner!==u.id&&(hosted||u.role!=='admin')))fail('Document not found.',404);
    tx(()=>budget('read',10000));
    const f=await bucket.get(keyOf(row));
    const format=mimeFixture?one('SELECT mime,extension,digest FROM employee_document_format WHERE tenant=? AND id=?',row.tenant,row.id):
      {mime:'application/pdf',extension:'pdf',digest:fixtureHash};
    const accept={'pdf':'application/pdf','png':'image/png','jpg':'image/jpeg'};
    if(!format||!Object.hasOwn(accept,format.extension)||accept[format.extension]!==format.mime||!f||f.size!==row.bytes||(!mimeFixture&&f.size!==fixture.length))fail('Document unavailable.',404);
    const out=Buffer.from(await f.arrayBuffer());
    if(out.length!==row.bytes||digest(out)!==format.digest)fail('Document unavailable.',404);
    if(mimeFixture&&!classifyEmployeeDocument(out,'file.'+format.extension,format.mime))fail('Document unavailable.',404);
    const current=recheck();
    if((hosted||current.role!=='admin')&&row.owner!==current.id)fail('Document not found.',404);
    tx(()=>{
     if(!one("SELECT id FROM employee_documents WHERE tenant=? AND id=? AND state='ready'",current.tenant,row.id))fail('Document not found.',404);
     audit(current,'download',row.id);
    });
    return attachment(res,out,(hosted?'arrow-hr-document-':'arrow-hr-fictional-')+row.id+'.'+format.extension,format.mime);
   }
   fail('Not found.',404);
  }
  if(req.method!=='POST')fail('Method not allowed.',405);
  if(req.headers.origin!==expectedOrigin)fail('Only same-origin requests are accepted.',403);
  if(path==='/api/employee-documents/delete'){
   rate(req,'document-delete',30);
   const x=docId(query),fresh=recheck();
   const row=tx(()=>{
    const r=one('SELECT * FROM employee_documents WHERE tenant=? AND id=? AND owner=?',fresh.tenant,x,fresh.id);
    if(!r)fail('Document not found.',404);
    if(r.state==='ready'){
     run("UPDATE employee_documents SET state='reserved' WHERE tenant=? AND id=?",fresh.tenant,x);
     run('INSERT INTO employee_document_cleanup VALUES(?,?,?)',fresh.tenant,x,fresh.id);
     audit(fresh,'delete-requested',x);
    }else if(!one('SELECT id FROM employee_document_cleanup WHERE tenant=? AND id=? AND owner=?',fresh.tenant,x,fresh.id))fail('Document not found.',404);
    return r;
   });
   // Only previously published objects reach this path. Quarantine failures never do.
   // A failed cleanup keeps the hidden row charged until its object is removed.
   try{await bucket.delete(keyOf(row));}
   catch{fail('Document hidden; storage cleanup can be retried.',503);}
   tx(()=>{
    if(!one('SELECT id FROM employee_document_cleanup WHERE tenant=? AND id=? AND owner=?',row.tenant,x,row.owner))return;
    audit(fresh,'delete-completed',x);
    run('DELETE FROM employee_document_cleanup WHERE tenant=? AND id=?',row.tenant,x);
    run("DELETE FROM employee_documents WHERE tenant=? AND id=? AND state='reserved'",row.tenant,x);
   });
   return json(res,200,{status:'removed'});
  }
  if(path!=='/api/employee-documents')fail('Method not allowed.',405);
  rate(req,'document-upload',30);
  if(hosted&&!(Date.parse(w.trial_ends)>Date.now()))fail('Trial uploads have ended. You can still download or delete your files.',403);
  if(!mimeFixture&&req.headers['content-type']!=='application/pdf')fail('Use the supplied fictional PDF.',415);
  const category=query.get('category');
  if(!types.includes(category))fail('Choose a document category.');
  let length=0;const parts=[];
  for await(const chunk of req){
   length+=chunk.length;
   if(length>(hosted?hostedDocumentLimit:documentLimit))fail('File exceeds the upload limit.',413);
   parts.push(chunk);
  }
  if(hosted&&!/^file\.(pdf|png|jpe?g)$/.test(query.get('filename')||''))fail('Unsupported file type.',415);
  const bytes=Buffer.concat(parts);
  const digestHex=digest(bytes);
  const format=mimeFixture?classifyEmployeeDocument(bytes,query.get('filename'),req.headers['content-type']):
    bytes.length===fixture.length&&digestHex===fixtureHash?{mime:'application/pdf',extension:'pdf'}:null;
  if(!format)fail(mimeFixture?'Choose a PDF, PNG, JPG or JPEG that matches its file type.':'This pilot accepts only the supplied fictional PDF.',mimeFixture?415:422);
  const current=recheck(), r={tenant:current.tenant,id:id(),owner:current.id,category,bytes:length,created:now()};
  tx(()=>{
   const totals=one('SELECT count(*) AS n,coalesce(sum(bytes),0) AS used FROM employee_documents');
   const org=one('SELECT count(*) AS n,coalesce(sum(bytes),0) AS used FROM employee_documents WHERE tenant=?',current.tenant);
   if(totals.n>=maxRecords||totals.used+length>totalCap||org.n>=maxTenantRecords||org.used+length>tenantCap)fail('Pilot storage limit reached.',409);
   budget('write',1000);
   run("INSERT INTO employee_documents VALUES(?,?,?,?,?,'reserved',?)",r.tenant,r.id,r.owner,r.category,r.bytes,r.created);
   if(mimeFixture)run('INSERT INTO employee_document_format VALUES(?,?,?,?,?)',r.tenant,r.id,format.mime,format.extension,digestHex);
  });
  try{
   const httpMetadata={contentType:format.mime,cacheControl:'private, no-store'};
   if(staged)await staged.clear({key:keyOf(r),data:bytes,httpMetadata,recheck});
   else if(hosted){
    const created=await bucket.put(keyOf(r),bytes,{httpMetadata,onlyIf:{etagDoesNotMatch:'*'}});
    if(created===null)throw Object.assign(new Error('Storage conflict; nothing was published.'),{status:503,storageConflict:true});
   }else await bucket.put(keyOf(r),bytes,{httpMetadata});
   const fresh=recheck();
   tx(()=>{run("UPDATE employee_documents SET state='ready' WHERE tenant=? AND id=?",r.tenant,r.id);audit(fresh,'upload',r.id);});
  }catch(err){
   // On staged failures, never blindly delete an object from either store:
   // a disputed conditional write may have collided with a previously held key.
   // A charged, invisible reservation stays for explicit reconciliation.
   if(!staged&&!err.storageConflict){
    let removed=false;try{await bucket.delete(keyOf(r));removed=true;}catch{}
    if(removed)tx(()=>run("DELETE FROM employee_documents WHERE tenant=? AND id=? AND state='reserved'",r.tenant,r.id));
    else if(hosted)tx(()=>run('INSERT OR IGNORE INTO employee_document_cleanup VALUES(?,?,?)',r.tenant,r.id,r.owner));
   }
   if(err.status)throw err;
   fail('Storage unavailable; nothing was published.',503);
  }
  return json(res,201,info(r));
 }};
}
