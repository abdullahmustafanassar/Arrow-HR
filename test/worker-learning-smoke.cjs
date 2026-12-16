const {Miniflare,convertV4MiniflareOptions}=require(process.env.MINIFLARE_MODULE||'miniflare');
const {createHash}=require('node:crypto');
const {resolve,dirname,basename}=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const entry=resolve(process.argv[2]);process.chdir(dirname(entry));
 const base='https://hr.arrowsolutions-eg.com',invite='fictional-academy-worker-invite',pwd='Synthetic-Training!2026';
 const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,modules:true,scriptPath:basename(entry),
  compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],durableObjects:{HR_PILOT:{className:'HrPilotStore',useSQLite:true}},
  bindings:{HR_LEARNING_ENABLED:'1',HR_PILOT_INVITE_HASHES:createHash('sha256').update(invite).digest('hex')}
 }));
 try{
  const client=()=>{let cookie='';return async(path,body,n=200,host=base)=>{
   const r=await mf.dispatchFetch(host+path,{method:body?'POST':'GET',headers:{cookie,...(body?{Origin:host,'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
   assert.equal(r.status,n,await r.clone().text());cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return r.json();
  };};
  const a=client(),e=client(),anon=client(),act=(c,module,action,data,n)=>c('/api/action',{module,action,data},n);
  await anon('/api/learning',null,401);
  await anon('/api/learning',null,404,'https://alternate.example.test');
  await a('/api/trial',{invite,email:'academy-admin@example.test',name:'HR Test Admin',company:'Fictional Cairo Office',password:pwd},201);
  const staff=await act(a,'employees','create',{title:'Sample Learner',status:'active'});
  const employeeId=staff.records.employees.find(r=>r.title==='Sample Learner').id;
  await act(a,'employees','invite',{id:employeeId,email:'learner@example.test',role:'employee',password:pwd});
  await e('/api/login',{email:'learner@example.test',password:pwd});
  const catalog=await act(a,'academy','create',{title:'Fictional onboarding',status:'active',notes:'Read two examples and write a summary.'});
  const courseId=catalog.records.academy.find(r=>r.title==='Fictional onboarding').id;
  await act(a,'academy','assign-course',{courseId,employeeId});
  const {id}=((await e('/api/learning')).items)[0];
  await act(e,'academy','open-course',{id});
  await act(e,'academy','submit-course',{id,evidence:'Summarized the two fictional examples.'});
  await act(e,'academy','verify-course',{id},403);
  await act(a,'academy','verify-course',{id});
  assert.equal((await e('/api/learning')).items[0].status,'completed');
  console.log('Canonical hosted opt-in, invite-only flow, learner evidence and independent admin verification passed.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
