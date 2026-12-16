import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyEmployeeDocument as classify} from '../employee-document-mime.mjs';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8//8/AwMDEwMDAwMDAwAkBgMB/DXemwAAAABJRU5ErkJggg==','base64'), jpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==','base64'), pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
test('server-derived MIME allows PDF, PNG, JPG and JPEG',()=>{
 for(const [bytes,name,type,extension] of [[pdf,'file.pdf','application/pdf','pdf'],[png,'FILE.PNG','image/png','png'],[jpeg,'file.jpg','image/jpeg','jpg'],[jpeg,'file.jpeg','image/jpeg','jpg']]) assert.deepEqual(classify(bytes,name,type),{mime:type,extension});
 assert.equal(classify(png,'f.png','application/octet-stream').mime,'image/png');
});
test('type disagreement, unsupported names and incomplete files are rejected',()=>{
 for(const [b,n,m] of [[png,'f.pdf','application/pdf'],[jpeg,'f.jpeg','image/png'],[png,'../f.png','image/png'],[png,'f.png.exe','image/png'],[png.subarray(0,32),'f.png','image/png'],[jpeg.subarray(0,32),'f.jpg','image/jpeg'],[Buffer.from('%PDF-1.4\n'),'f.pdf','application/pdf']]) assert.equal(classify(b,n,m),null);
});

test('signed-in loopback upload returns and removes exact bytes for all four extensions',async()=>{
 const {createServer}=await import('node:http');
 const {DatabaseSync}=await import('node:sqlite');
 const {createCore}=await import('../core.mjs');
 const {memoryDocumentBucket}=await import('../employee-documents.mjs');
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const store=memoryDocumentBucket(),keys=new Set();
 const bucket={...store,async put(k,b){await store.put(k,b);keys.add(k);},async delete(k){await store.delete(k);keys.delete(k);}};
 const {api,json}=createCore({db,DEMO:true,transaction:tx,documentsBucket:bucket,documentsMimeFixture:true,
  documentsAllowed:req=>req.headers.host.startsWith('127.0.0.1:')});
 const server=createServer(async(req,res)=>{try{await api(req,res,new URL(req.url,'http://127.0.0.1').pathname);}catch(e){json(res,e.status||500,{error:e.status?e.message:'Internal error'});}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port, route='/api/employee-documents';
 const client=()=>{let cookies='';return async(path,opts={})=>{
  const r=await fetch(origin+path,{...opts,headers:{cookie:cookies,...opts.headers}});
  cookies=r.headers.getSetCookie()[0]?.split(';')[0]||cookies;
  return r;
 }};
 const employee=client(), manager=client();
 const read=r=>r.json();
 const signIn=(c,name)=>c('/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
  body:JSON.stringify({email:name+'@arrowhr.example',password:'ArrowHR-Demo!2026',view:'directory'})});
 const upload=(name,mime,body)=>employee(route+'?'+new URLSearchParams({category:'contract',filename:name}),
  {method:'POST',headers:{origin,'content-type':mime},body});
 const deleteFile=id=>employee(route+'/delete?id='+id,{method:'POST',headers:{origin}});
 try{
  assert.equal((await signIn(employee,'employee')).status,200);
  assert.equal((await signIn(manager,'manager')).status,200);
  assert.equal((await read(await employee('/api/session'))).documentMimeFixture,true);
  assert.equal((await upload('not-a-pdf.pdf','application/pdf',png)).status,415);
  assert.equal(keys.size,0);
  const pdfResponse=await employee(route+'/fixture');
  const validPDF=Buffer.from(await pdfResponse.arrayBuffer());
  for(const [name,type,bytes] of [['sample.pdf','application/pdf',validPDF],['sample.png','image/png',png],
    ['sample.jpg','image/jpeg',jpeg],['sample.jpeg','image/jpeg',jpeg]]){
   const response=await upload(name,type,bytes);const data=await read(response);
   assert.equal(response.status,201,JSON.stringify(data));assert.equal(keys.size,1);
   const path=route+'/download?id='+data.id;
   assert.equal((await manager(path)).status,404);assert.equal((await client()(path)).status,401);
   const result=await employee(path);
   assert.equal(result.headers.get('content-type'),type);
   assert.equal(result.headers.get('x-content-type-options'),'nosniff');
   assert.match(result.headers.get('content-disposition'),/^attachment;/);
   assert.deepEqual(Buffer.from(await result.arrayBuffer()),bytes);
   assert.equal((await deleteFile(data.id)).status,200);
   assert.equal((await employee(path)).status,404);assert.equal(keys.size,0);
  }
  assert.deepEqual((await read(await employee(route))).items,[]);
  assert.equal(db.prepare('SELECT count(*) AS n FROM employee_document_format').get().n,0);
 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
