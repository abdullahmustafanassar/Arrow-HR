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
  const date=new Date(Date.now()+4*86400000).toISOString().slice(0,10);
  const details={revision:'0',date,time:'09:30',timezone:'Africa/Cairo'};
  await act(anon,'recruiting','schedule-interview',{id:'missing',...details},401);
  await a('/api/trial',{invite,email:'interview-admin@example.test',name:'HR Test Admin',company:'Fictional Cairo Office',password:pwd},201);
  const role=(await act(a,'recruiting','open-role',{title:'Synthetic requisition',department:'Synthetic team'})).records.recruiting[0];
  const candidate=(await act(a,'recruiting','add-candidate',{requisitionId:role.id,title:'Fictional applicant',email:'sample@example.test'})).records.recruiting.find(x=>x.status==='applied');
  const id=candidate.id;
  await act(a,'recruiting','schedule-interview',{id,...details},409);
  for(const kind of ['screen','interview'])await act(a,'recruiting',kind,{id});
  let result=await act(a,'recruiting','schedule-interview',{id,...details});
  assert.equal(result.records.recruiting.find(x=>x.id===id).data.interview.timezone,'Africa/Cairo');
  result=await act(a,'recruiting','cancel-interview',{id,revision:1});
  const cancelled=result.records.recruiting.find(x=>x.id===id);
  assert.equal(cancelled.status,'interviewing');assert.equal(cancelled.data.interview.state,'cancelled');
  assert.equal(cancelled.data.interviewHistory.length,2);
  console.log('Canonical Worker: private scheduling, signed-in stage gating, cancellation and audit history verified.');
 }finally{await mf.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
