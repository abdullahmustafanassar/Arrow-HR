const {Miniflare,convertV4MiniflareOptions = options=>options}=require(process.env.MINIFLARE_MODULE||'miniflare');
const {createHash}=require('node:crypto');
const {readdirSync}=require('node:fs');
const {resolve,dirname,basename}=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const entry=resolve(process.argv[2]||'cloudflare.mjs');process.chdir(dirname(entry));
 const base='https://hr.arrowsolutions-eg.com',password='Synthetic-Benefits!2090';
 const invites=['fictional-benefits-a','fictional-benefits-b'];
 const mf=new Miniflare(convertV4MiniflareOptions({
  host:'127.0.0.1',port:0,modules:readdirSync('.').filter(x=>x.endsWith('.mjs')&&x!=='server.mjs').sort((a,b)=>(a!==basename(entry))-(b!==basename(entry))).map(path=>({type:'ESModule',path})),modulesRoot:dirname(entry),
  compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
  durableObjects:{HR_PILOT:{className:'HrPilotStore',useSQLite:true}},
  bindings:{HR_PILOT_INVITE_HASHES:invites.map(x=>createHash('sha256').update(x).digest('hex')).join(',')}
 }));
 try {
  const client=()=>{let cookie='';return async(path,body,expected=200)=>{
   const r=await mf.dispatchFetch(base+path,{method:body?'POST':'GET',
    headers:{cookie,...(body?{Origin:base,'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined});
   assert.equal(r.status,expected,await r.clone().text());
   cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return r.json();
  };};
  const admin=client(),employee=client(),manager=client(),otherTenant=client(),anonymous=client();
  const action=(c,module,action,data,status)=>c('/api/action',{module,action,data},status);
  const benefit=(c,kind,data,status)=>action(c,'benefits',kind,data,status);
  const trial=(c,i)=>c('/api/trial',{invite:invites[i],email:'benefits-owner-'+i+'@example.test',name:'Fictional Owner',company:'Fictional Cairo Office '+i,password},201);
  const staff=async(role)=>{
   const title='Fictional '+role,email=role+'-benefits@example.test';
   const record=(await action(admin,'employees','create',{title,status:'active'})).records.employees.find(r=>r.title===title);
   await action(admin,'employees','invite',{id:record.id,email,role,password});
   await ({employee,manager})[role]('/api/login',{email,password});
  };
  await anonymous('/api/state',null,401);
  await trial(admin,0);await trial(otherTenant,1);await staff('employee');await staff('manager');
  const plan=(await benefit(admin,'open-plan',{title:'Fictional benefits plan',start:'2020-01-01',end:'2098-01-01',description:'Synthetic plan only'})).records.benefits.find(r=>r.data.kind==='plan');
  const enrollment=(await benefit(employee,'request-benefit',{planId:plan.id})).records.benefits.find(r=>r.status==='requested');
  await benefit(admin,'enroll',{id:enrollment.id});
  const eventOn=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const request={enrollmentId:enrollment.id,event:'household-change',eventOn,description:'This text must not persist'};
  await benefit(manager,'request-benefit-change',request,404);
  const opened=await benefit(employee,'request-benefit-change',request);
  await benefit(employee,'request-benefit-change',request,409);
  const change=opened.records.benefits.find(r=>r.status==='change-requested');
  assert.ok(change);assert.equal(change.data.eventOn,eventOn);assert.ok(!Object.hasOwn(change.data,'description'));
  const visible=async c=>(await c('/api/state')).records.benefits.filter(r=>r.id===change.id);
  assert.deepEqual(await visible(manager),[]);assert.deepEqual(await visible(otherTenant),[]);
  await benefit(otherTenant,'approve-benefit-change',{id:change.id},404);
  await benefit(employee,'approve-benefit-change',{id:change.id},409);
  await benefit(admin,'approve-benefit-change',{id:change.id});
  assert.equal((await visible(employee))[0].status,'change-approved');
  assert.equal((await employee('/api/state')).records.benefits.find(r=>r.id===enrollment.id).status,'enrolled');
  await benefit(admin,'approve-benefit-change',{id:change.id},409);
  const withdrawn=(await benefit(employee,'request-benefit-change',request)).records.benefits.find(r=>r.status==='change-requested');
  await benefit(employee,'withdraw-benefit-change',{id:withdrawn.id});
  await benefit(admin,'decline-benefit-change',{id:withdrawn.id},409);
  console.log('Isolated Worker: private Cairo benefit change, duplicate prevention, tenant/role isolation, approval and withdrawal verified.');
 } finally {await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
