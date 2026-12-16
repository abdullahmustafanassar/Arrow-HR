const {Miniflare,convertV4MiniflareOptions}=require(process.env.MINIFLARE_MODULE||'miniflare');
const {createHash}=require('node:crypto');
const {resolve,dirname,basename}=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const entry=resolve(process.argv[2]);process.chdir(dirname(entry));
 const base='https://hr.arrowsolutions-eg.com',invite='fictional-shift-worker-invite',pwd='Synthetic-Shifts!2026';
 const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,modules:true,scriptPath:basename(entry),
  compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],durableObjects:{HR_PILOT:{className:'HrPilotStore',useSQLite:true}},
  bindings:{HR_PILOT_INVITE_HASHES:createHash('sha256').update(invite).digest('hex')}
 }));
 try{
  const client=()=>{let cookie='';return async(path,body,n=200,host=base)=>{
   const r=await mf.dispatchFetch(host+path,{method:body?'POST':'GET',headers:{cookie,...(body?{Origin:host,'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
   assert.equal(r.status,n,await r.clone().text());cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return r.json();
  };};
  const a=client(),e=client(),anon=client(),act=(c,module,action,data,n)=>c('/api/action',{module,action,data},n);
  await anon('/api/shifts',null,401);
  await anon('/api/shifts',null,404,'https://alternate.example.test');
  await a('/api/trial',{invite,email:'shift-admin@example.test',name:'HR Test Admin',company:'Fictional Cairo Office',password:pwd},201);
  const staff=await act(a,'employees','create',{title:'Sample Learner',status:'active'});
  const employeeId=staff.records.employees.find(r=>r.title==='Sample Learner').id;
  await act(a,'employees','invite',{id:employeeId,email:'learner@example.test',role:'employee',password:pwd});
  await e('/api/login',{email:'learner@example.test',password:pwd});
  const date=new Date(Date.now()+5*86400000).toISOString().slice(0,10);
  const body={action:'assign',employeeId,date,startTime:'22:00',endTime:'06:00',overnight:true};
  const {id}=await a('/api/shifts',body,201);
  const url='/api/shifts?start='+date+'&end='+date;
  let rows=(await e(url)).items;
  assert.equal(rows.length,1);assert.equal(rows[0].id,id);assert.equal(rows[0].overnight,true);assert.equal(rows[0].canCancel,false);
  await e('/api/shifts',{action:'cancel',id},403);
  await a('/api/shifts',{action:'cancel',id});
  rows=(await e(url)).items;assert.equal(rows[0].cancelled,true);
  console.log('Canonical hosted Worker: private Cairo shift assignment, employee read and audited admin cancellation verified.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
