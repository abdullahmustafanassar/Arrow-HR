import {shiftSchema,makeShiftSchedule} from './shift-schedule.mjs';
import {learningSchema,makeLearning,isLearningAction} from './learning.mjs';
import {analyticsSchema,workforceAnalytics} from './workforce-analytics.mjs';
import {workspaceSwitchPreview} from './workspace-switch-preview.mjs';
import {documentSchema,makeDocumentPilot} from './employee-documents.mjs';
import {workspaceAccessSchema,makeWorkspaceAccess} from './workspace-access.mjs';
import {registerSchema,makeWorkforceRegister} from './workforce-registers.mjs';
import {attributionSchema,sourceAttribution,reportableSource,displayAttribution} from './entity-attribution.mjs';
import {entityAccessSchema,makeLegalEntityAccess} from './legal-entity-access.mjs';
import {employeeDirectorySchema,makeEmployeeDirectory} from './employee-directory.mjs';
import {entitySchema,makeLegalEntities} from './legal-entities.mjs';
import {workflowSchema,makeEnterpriseWorkflows} from './enterprise-workflows.mjs';
import {normalizePhoto,makeEmployeeProfiles,profileFields,profileValue,photoRequestLimit} from './employee-profile.mjs';
import {buildOrganisation} from './organisation.mjs';
import {listedPacks,lookupPack,manualPack,displayPolicy} from './country-policy.mjs';
import {buildAccounts} from './accounts.mjs';
import {workforceModules,mayReadWorkforce,buildWorkforce} from './workflows.mjs';
import {createHash,createHmac,randomBytes,randomUUID,scryptSync,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
export function createCore({db,transaction,DEMO=false,originOverride='',hostedPilot=false,inviteHashes=[],hashPassword,verifyPassword,switchFixture=false,learningPilot=false,learningAllowed=()=>false,documentsBucket,documentsQuarantine,documentsMimeFixture=false,documentsHosted=false,documentsAllowed=()=>false}){
db.exec(`
CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,name TEXT,settings TEXT,trial_ends TEXT,plan TEXT);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, tenant TEXT REFERENCES workspaces(id),email TEXT UNIQUE,name TEXT,role TEXT CHECK(role IN ('admin','manager','employee')),password TEXT,employee_id TEXT);
CREATE TABLE IF NOT EXISTS account_disables(tenant TEXT REFERENCES workspaces(id),user_id TEXT REFERENCES users(id),disabled_at TEXT NOT NULL,disabled_by TEXT REFERENCES users(id),PRIMARY KEY(tenant,user_id));
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user TEXT REFERENCES users(id),expires INTEGER);
CREATE TABLE IF NOT EXISTS records(tenant TEXT REFERENCES workspaces(id),module TEXT,id TEXT,title TEXT,status TEXT,data TEXT,owner TEXT,created TEXT,updated TEXT,PRIMARY KEY(tenant,module,id));
CREATE INDEX IF NOT EXISTS records_look ON records(tenant,module,owner);
CREATE TABLE IF NOT EXISTS audit(tenant TEXT REFERENCES workspaces(id),id TEXT PRIMARY KEY,actor TEXT,module TEXT,action TEXT,target TEXT,at TEXT);
CREATE TABLE IF NOT EXISTS policy_revisions(seq INTEGER PRIMARY KEY AUTOINCREMENT,tenant TEXT NOT NULL REFERENCES workspaces(id),country TEXT NOT NULL,pack TEXT NOT NULL,actor TEXT,effective_at TEXT NOT NULL,settings TEXT NOT NULL,kind TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS policy_revisions_scope ON policy_revisions(tenant,effective_at,seq);
CREATE TABLE IF NOT EXISTS org_departments(tenant TEXT NOT NULL REFERENCES workspaces(id),id TEXT NOT NULL,name TEXT NOT NULL,name_key TEXT NOT NULL,code TEXT NOT NULL,code_key TEXT NOT NULL,parent_id TEXT,lead_employee_id TEXT,updated_at TEXT NOT NULL,archived_at TEXT,PRIMARY KEY(tenant,id));
CREATE INDEX IF NOT EXISTS org_departments_scope ON org_departments(tenant,archived_at,name_key);
CREATE TABLE IF NOT EXISTS employee_photos(tenant TEXT NOT NULL REFERENCES workspaces(id),employee_id TEXT NOT NULL,mime TEXT NOT NULL,base64 TEXT NOT NULL,PRIMARY KEY(tenant,employee_id));
CREATE TABLE IF NOT EXISTS event_covers(tenant TEXT NOT NULL REFERENCES workspaces(id),event_id TEXT NOT NULL,mime TEXT NOT NULL,base64 TEXT NOT NULL,PRIMARY KEY(tenant,event_id));
CREATE TABLE IF NOT EXISTS blog_covers(tenant TEXT NOT NULL REFERENCES workspaces(id),article_id TEXT NOT NULL,mime TEXT NOT NULL,base64 TEXT NOT NULL,PRIMARY KEY(tenant,article_id));
CREATE INDEX IF NOT EXISTS blog_records_budget ON records(module,status) WHERE module='blog';
${workflowSchema}
${entitySchema}
${entityAccessSchema}
${attributionSchema}
CREATE TABLE IF NOT EXISTS attempts(k TEXT PRIMARY KEY,hits INTEGER,until INTEGER);
CREATE TABLE IF NOT EXISTS devices(tenant TEXT REFERENCES workspaces(id),id TEXT,owner TEXT REFERENCES users(id),digest TEXT,label TEXT,status TEXT,created TEXT,updated TEXT,PRIMARY KEY(tenant,id),UNIQUE(tenant,owner,digest));`);
db.exec(shiftSchema+analyticsSchema+employeeDirectorySchema+registerSchema+workspaceAccessSchema+(learningPilot?learningSchema:'')+(documentsBucket?documentSchema:''));
const all=(s,...p)=>db.prepare(s).all(...p),one=(s,...p)=>db.prepare(s).get(...p),run=(s,...p)=>db.prepare(s).run(...p);
const tx=transaction;
let switcher;
const now=()=>new Date().toISOString(),id=randomUUID,random=()=>randomBytes(32).toString('hex'),hash=x=>createHash('sha256').update(x).digest('hex');
run('INSERT OR IGNORE INTO config VALUES(?,?)','device',random());
const sign=x=>createHmac('sha256',one('SELECT v FROM config WHERE k=?','device').v).update(x).digest('hex');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const pwd=(p,s=randomBytes(16).toString('hex'))=>s+':'+scryptSync(p,s,64).toString('hex');
let dummy;
const digestPassword=hashPassword||pwd;
async function check(p,h){
 if(!h){if(!dummy)dummy=Promise.resolve(digestPassword('invalid-account'));h=await dummy;}
 if(verifyPassword)return verifyPassword(p,h);
 return equal(pwd(p,h.split(':')[0]),h);
}
const cfg={timezone:'Africa/Cairo',currency:'EGP',locale:'en',workweek:[0,1,2,3,4],leaveDays:21,attendanceMode:'flexible',siteName:'Main office',siteLat:30.101,siteLng:31.325,radiusMeters:200,deviceRequired:false};
const mods=['employees','attendance','leave','payroll','academy','events','blog','lifecycle','projects','skills',...workforceModules];
const fields={employees:'email department position location employmentType hireDate startDate managerId',academy:'category track trainer duration course due dueDate date capacity progress notes',events:'date time location capacity organizer notes',blog:'articleBody',lifecycle:'employee stage due dueDate owner notes checklist',projects:'owner due dueDate date team progress notes milestone',skills:'employee skill level evidence expiry notes'};
function fail(message,status=400){throw Object.assign(new Error(message),{status});}
function txt(v,m=120){if(typeof v!=='string'||!v.trim()||v.trim().length>m||/[\u0000-\u001f\u007f]/u.test(v))fail('Invalid text field.');return v.trim();}
function num(v,lo,hi){const n=Number(v);if(v===null||v===''||!['number','string'].includes(typeof v)||!Number.isFinite(n)||n<lo||n>hi)fail('Invalid numeric field.');return n;}
function em(v){const s=txt(v,180).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(s))fail('Invalid email.');return s;}
function pass(v){if(typeof v!=='string'||v.length<12||v.length>128)fail('Use a password of 12 to 128 characters.');return v;}
function dt(v){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail('Use a valid YYYY-MM-DD date.');return v;}
function trialEnd(){const t=new Date(),day=t.getUTCDate();t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()+1);t.setUTCDate(Math.min(day,new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate()));return t.toISOString();}
function access(u,...roles){if(!roles.includes(u.role))fail('Not permitted for this role.',403);}
const learning=makeLearning({all,one,run,fail,txt,id,now,find});
const canLearn=req=>learningPilot&&(localDemo(req)||learningAllowed(req));
const profiles=makeEmployeeProfiles({all,one,run,fail,now});
const workspaceAccess=makeWorkspaceAccess({all,one,run,fail,access,txt,now,sign,equal});
const accounts=buildAccounts({all,one,run,fail,access,txt,now,listCapabilities:workspaceAccess.listFor});
function user(u){return u?{id:u.id,email:u.email,name:u.name,role:u.role,capabilities:workspaceAccess.list(u)}:null;}
function org(w,u){if(!w)return null;const s=JSON.parse(w.settings);if(u.role!=='admin'){delete s.siteLat;delete s.siteLng;}return {id:w.id,name:w.name,settings:s,trialEnds:w.trial_ends,trialActive:Date.parse(w.trial_ends)>Date.now(),plan:w.plan,demo:w.plan==='demo'};}
function add(t,m,own,title,status,data,x=id()){const at=now();run('INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?)',t,m,x,title,status,JSON.stringify(data),own,at,at);return x;}
function attributedAdd(u,module,title,status,data,start,end=start){
 const x=add(u.tenant,module,u.id,title,status,data);
 const snapshot=sourceAttribution(u.tenant,u.employee_id,start,end,all);
 run('INSERT INTO source_entity_attribution(tenant,module,source_id,snapshot) VALUES(?,?,?,?)',u.tenant,module,x,JSON.stringify(snapshot));
 return x;
}
function change(u,r,status,data=JSON.parse(r.data),title=r.title){run('UPDATE records SET title=?,status=?,data=?,updated=? WHERE tenant=? AND module=? AND id=?',title,status,JSON.stringify(data),now(),u.tenant,r.module,r.id);return r.id;}
function find(u,m,v){const r=one('SELECT * FROM records WHERE tenant=? AND module=? AND id=? AND status!=?',u.tenant,m,txt(v,64),'archived');if(!r)fail('Record not found.',404);return r;}
function team(u,employeeId){if(u.role==='admin')return true;if(u.role!=='manager'||!employeeId)return false;const r=one("SELECT data FROM records WHERE tenant=? AND module='employees' AND id=? AND status!='archived'",u.tenant,employeeId);return !!r&&JSON.parse(r.data).managerId===u.id;}
function teamUser(u,owner){return u.role==='admin'||team(u,one('SELECT employee_id FROM users WHERE tenant=? AND id=?',u.tenant,owner||'')?.employee_id);}
const legalEntityAccess=makeLegalEntityAccess({all,one,run,access,fail,txt,id,now,sign,equal,localDay});
const legalEntities=makeLegalEntities({all,one,run,access,fail,txt,dt,id,now,sign,equal,find,localDay});
const organisation=buildOrganisation({all,one,run,id,now,find,change,txt,fail,access});
const enterpriseWorkflows=makeEnterpriseWorkflows({all,one,run,fail,access,txt,now,id,sign,equal,add,find,teamUser});
function map(r){return {id:r.id,title:r.title,status:r.status,data:JSON.parse(r.data),createdAt:r.created,updatedAt:r.updated};}
const directoryShell=(u,w,req)=>({directoryOnly:true,...(switcher?{workspaceSwitchPreview:true}:{}),user:user(u),workspace:org(w,u),entityAccess:legalEntityAccess.capabilities(u,w),documentPilot:!!req&&documentPilot.canUse(req,u,w),documentMimeFixture:documentsMimeFixture,documentHosted:documentsHosted,records:{}});
const employeeDirectory=makeEmployeeDirectory({all,fail,sign,equal,map,profiles});
const shifts=makeShiftSchedule({all,one,run,access,dt,txt,fail,id,now,localDay,sign,equal});
const workforceRegister=makeWorkforceRegister({all,fail,sign,equal,dt,map});
function state(u,w,req){
 const profileInfo=profiles.metadata(u);
 const records=Object.fromEntries([...mods,'vacations','salary','devices','audit'].map(k=>[k,[]]));
 const sourceQuery=u.role==='admin'
  ? 'SELECT r.*,a.snapshot AS entity_attribution FROM records r LEFT JOIN source_entity_attribution a ON a.tenant=r.tenant AND a.module=r.module AND a.source_id=r.id WHERE r.tenant=? AND r.status!=? ORDER BY r.updated DESC LIMIT 4000'
  : 'SELECT * FROM records WHERE tenant=? AND status!=? ORDER BY updated DESC LIMIT 4000';
 for(const r of all(sourceQuery,u.tenant,'archived')){
  if(!Object.hasOwn(records,r.module))continue;
  if(workforceModules.includes(r.module)&&!mayReadWorkforce(u,r,teamUser))continue;
  if(u.role!=='admin'){
   if(r.module==='payroll'||(r.module==='blog'&&r.status!=='published'))continue;
   if(r.module==='employees'&&r.id!==u.employee_id&&!team(u,r.id))continue;
   if(['attendance','leave','lifecycle','skills'].includes(r.module)&&r.owner!==u.id&&!teamUser(u,r.owner))continue;
  }
  const item=map(r);
  if(req&&canLearn(req)&&u.role!=='admin'&&r.module==='academy')delete item.data.notes;
  if(u.role==='admin'&&reportableSource(r.module))item.entityAttribution=displayAttribution(r.entity_attribution);
  records[r.module].push(r.module==='employees'?profiles.employee(u,r,item,profileInfo):(workforceModules.includes(r.module)?{...item,own:r.owner===u.id}:item));
 }
 records.vacations=records.leave.filter(r=>r.status==='approved');records.salary=records.payroll;
 const ds=u.role==='admin'?all('SELECT * FROM devices WHERE tenant=? ORDER BY updated DESC LIMIT 500',u.tenant):all('SELECT * FROM devices WHERE tenant=? AND owner=? ORDER BY updated DESC LIMIT 100',u.tenant,u.id);
 records.devices=ds.map(r=>({id:r.id,title:r.label,status:r.status,data:{owner:r.owner},createdAt:r.created,updatedAt:r.updated}));
 if(u.role==='admin')records.audit=all('SELECT * FROM audit WHERE tenant=? ORDER BY at DESC LIMIT 150',u.tenant).map(r=>({id:r.id,title:r.action,status:r.module,data:{actor:r.actor,target:r.target},createdAt:r.at,updatedAt:r.at}));
 const workspace=org(w,u);
 const open=one("SELECT * FROM records WHERE tenant=? AND module='attendance' AND owner=? AND status='checked-in' ORDER BY created DESC LIMIT 1",u.tenant,u.id);
 const checkoutMode=open?(recordPolicy(open)||workspace.settings).attendanceMode:null;
 return {...(switcher?{workspaceSwitchPreview:true}:{}),user:user(u),workspace,records,...(req&&canLearn(req)?{learning:learning.list(u)}:{}),documentPilot:!!req&&documentPilot.canUse(req,u,w),documentMimeFixture:documentsMimeFixture,documentHosted:documentsHosted,settings:workspace.settings,checkoutMode,organisation:organisation.read(u),entityAccess:legalEntityAccess.capabilities(u,w),...(u.role==='admin'?{countryPolicy:policyMeta(u.tenant,workspace.settings)}:{})};
}
function rate(req,kind,max){const k=hash(kind+':'+req.socket.remoteAddress),t=Date.now();const r=one('INSERT INTO attempts VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET hits=CASE WHEN until<=? THEN 1 ELSE hits+1 END,until=CASE WHEN until<=? THEN excluded.until ELSE until END RETURNING hits',k,1,t+900000,t,t);if(r.hits>max)fail('Too many attempts. Try again later.',429);}
function jar(req){return Object.fromEntries(String(req.headers.cookie||'').split(';').map(x=>x.trim().split('=',2)).filter(x=>x.length===2));}
function cookie(req,res,k,v,age){
 const prior=res.getHeader('Set-Cookie')||[],secure=req.socket.encrypted||String(originOverride||'').startsWith('https:');
 res.setHeader('Set-Cookie',[...prior,`${k}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure?'; Secure':''}`]);
}
function session(req,res,u,remember=false){const s=random(),seconds=remember===true?30*86400:8*3600;run('DELETE FROM sessions WHERE expires<=? OR token=?',Date.now(),hash(jar(req).arrow_hr||''));run('INSERT INTO sessions VALUES(?,?,?)',hash(s),u.id,Date.now()+seconds*1000);cookie(req,res,'arrow_hr',s,seconds);}
function localDemo(req){
 const host=new URL(expectedOrigin(req)).hostname;
 return DEMO&&['localhost','127.0.0.1','[::1]'].includes(host);
}
function getSession(req){
 const s=jar(req).arrow_hr;if(!/^[a-f0-9]{64}$/.test(s||''))return [null,null];
 const token=hash(s);
 const u=one('SELECT u.* FROM users u JOIN sessions s ON s.user=u.id WHERE s.token=? AND s.expires>? AND NOT EXISTS (SELECT 1 FROM account_disables a WHERE a.tenant=u.tenant AND a.user_id=u.id)',token,Date.now());
 if(!u||switcher&&(!localDemo(req)||!switcher.allowed(u,token)))return [null,null];
 const w=one('SELECT * FROM workspaces WHERE id=?',u.tenant);
 return w&&(!localDemo(req)&&w.plan==='demo')?[null,null]:[u,w];
}
function browser(req){const [x,s]=String(jar(req).arrow_device||'').split('.');return /^[a-f0-9]{64}$/.test(x)&&equal(s,sign(x))?x:null;}
function validSettings(old,d){
 const s={...old};
 if(d.timezone!==undefined){s.timezone=txt(d.timezone,80);try{new Intl.DateTimeFormat('en',{timeZone:s.timezone}).format();}catch{fail('Use a valid time zone.');}}
 if(d.currency!==undefined){s.currency=txt(d.currency,3).toUpperCase();if(!Intl.supportedValuesOf('currency').includes(s.currency))fail('Use a valid currency.');}
 if(d.locale!==undefined){if(!['en','ar'].includes(d.locale))fail('Unsupported language.');s.locale=d.locale;}
 if(d.workweek!==undefined){const w=typeof d.workweek==='string'?d.workweek.split(',').map(x=>x.trim()):d.workweek;if(!Array.isArray(w)||!w.length||w.length>7)fail('Select valid working days.');s.workweek=[...new Set(w.map(x=>num(x,0,6)))].sort();if(s.workweek.some(x=>!Number.isInteger(x)))fail('Invalid weekday.');}
 if(d.leaveDays!==undefined)s.leaveDays=Math.floor(num(d.leaveDays,0,365));
 if(d.attendanceMode!==undefined){if(!['flexible','onsite'].includes(d.attendanceMode))fail('Unsupported attendance policy.');s.attendanceMode=d.attendanceMode;}
 for(const [k,low,high] of [['siteLat',-90,90],['siteLng',-180,180],['radiusMeters',30,20000]])if(d[k]!==undefined)s[k]=num(d[k],low,high);
 if(d.siteName!==undefined)s.siteName=txt(d.siteName);
 if(d.deviceRequired!==undefined){if(typeof d.deviceRequired!=='boolean')fail('Invalid device policy.');s.deviceRequired=d.deviceRequired;}
 return s;
}
const oldRevisionDate='0000-01-01T00:00:00.000Z';
function activePolicy(t){
 return one('SELECT seq,country,pack,actor,effective_at,settings,kind FROM policy_revisions WHERE tenant=? ORDER BY seq DESC LIMIT 1',t);
}
function recordPolicy(r){
 const saved=JSON.parse(r.data).policyRevision;
 const rev=saved===0
  ?one('SELECT settings FROM policy_revisions WHERE tenant=? AND kind=? ORDER BY seq LIMIT 1',r.tenant,'baseline')
  :Number.isSafeInteger(saved)
    ?one('SELECT settings FROM policy_revisions WHERE tenant=? AND seq=?',r.tenant,saved)
    :one('SELECT settings FROM policy_revisions WHERE tenant=? AND effective_at<=? ORDER BY seq DESC LIMIT 1',r.tenant,r.created);
 return rev?JSON.parse(rev.settings):null;
}
const revisionOut=r=>({revision:r.seq,country:r.country,version:r.pack,actor:r.actor,effectiveAt:r.effective_at===oldRevisionDate?null:r.effective_at,settings:displayPolicy(JSON.parse(r.settings)),kind:r.kind});
function policyMeta(t,s){
 const r=activePolicy(t);
 return {active:r?revisionOut(r):{revision:0,country:manualPack.country,version:manualPack.version,actor:null,effectiveAt:null,settings:displayPolicy(s),kind:'baseline'},packs:listedPacks,
 history:all('SELECT seq,country,pack,actor,effective_at,settings,kind FROM policy_revisions WHERE tenant=? ORDER BY seq DESC LIMIT 12',t).map(revisionOut)};
}
function savePolicy(u,old,settings,pack,kind){
 const r=activePolicy(u.tenant);
 if(!r)run('INSERT INTO policy_revisions(tenant,country,pack,actor,effective_at,settings,kind) VALUES(?,?,?,?,?,?,?)',u.tenant,manualPack.country,manualPack.version,null,oldRevisionDate,JSON.stringify(old),'baseline');
 const at=now();
 run('INSERT INTO policy_revisions(tenant,country,pack,actor,effective_at,settings,kind) VALUES(?,?,?,?,?,?,?)',u.tenant,pack.country,pack.version,u.id,at,JSON.stringify(settings),kind);
 run('UPDATE workspaces SET settings=? WHERE id=?',JSON.stringify(settings),u.tenant);
 return String(activePolicy(u.tenant).seq);
}
function policyPreview(u,w,d){
 access(u,'admin');
 const p=lookupPack(d.country);
 if(!p)fail('This country pack is not available.',422);
 if(!['preserve','defaults'].includes(d.mode)||p.country==='custom'&&d.mode!=='preserve')fail('Choose how to apply the pack.',422);
 const old=JSON.parse(w.settings);
 const fields=d.mode==='defaults'?p.defaults:{};
 const next=validSettings(old,fields), changes=Object.keys(fields).filter(k=>JSON.stringify(old[k])!==JSON.stringify(next[k])).map(k=>({field:k,from:old[k]??null,to:next[k]}));
 const token=hash(JSON.stringify([u.tenant,activePolicy(u.tenant)?.seq??0,w.settings,p.country,p.version,d.mode]));
 return {pack:p,changes,token,next,old};
}

function localDay(tz,at){const p=Object.fromEntries(new Intl.DateTimeFormat('en',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at===undefined?undefined:new Date(at)).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
function distance(la,lo,a,b){const r=x=>x*Math.PI/180,n=Math.sin(r(a-la)/2)**2+Math.cos(r(la))*Math.cos(r(a))*Math.sin(r(b-lo)/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(n,1)));}
function attendance(req,res,u,a,d,s){
 const device=browser(req);
 if(a==='enroll'){
  const raw=device||random(),digest=hash(raw),r=one('SELECT * FROM devices WHERE tenant=? AND owner=? AND digest=?',u.tenant,u.id,digest);
  if(r?.status==='revoked')fail('This browser was revoked.',403);
  let x=r?.id??id();if(!r)run('INSERT INTO devices VALUES(?,?,?,?,?,?,?,?)',u.tenant,x,u.id,digest,txt(d.label||'Current browser',90),'pending',now(),now());
  cookie(req,res,'arrow_device',raw+'.'+sign(raw),90*86400);return x;
 }
 if(a==='approve-device'||a==='revoke-device'){
  access(u,'admin');const x=txt(d.id,64),r=one('SELECT * FROM devices WHERE tenant=? AND id=?',u.tenant,x);
  if(!r)fail('Device not found.',404);
  if(a==='approve-device'&&r.status!=='pending')fail('Only pending devices can be approved.',409);
  run('UPDATE devices SET status=?,updated=? WHERE tenant=? AND id=?',a==='approve-device'?'approved':'revoked',now(),u.tenant,x);return x;
 }
 if(a==='exception'){
  const date=dt(d.date||localDay(s.timezone));
  return attributedAdd(u,'attendance',u.name,'exception-requested',{date,reason:txt(d.reason||d.notes,400)},date);
 }
 if(a==='resolve-exception'){
  access(u,'admin','manager');const r=find(u,'attendance',d.id);
  if(!teamUser(u,r.owner))fail('This employee is outside your scope.',403);
  if(r.status!=='exception-requested')fail('Only pending exceptions can be reviewed.',409);
  return change(u,r,d.approved===true?'exception-approved':'exception-rejected');
 }
 if(!['check-in','check-out'].includes(a))fail('Unsupported attendance action.');
 const open=one("SELECT * FROM records WHERE tenant=? AND module='attendance' AND owner=? AND status='checked-in' ORDER BY created DESC LIMIT 1",u.tenant,u.id);
 if(a==='check-out'&&open)s=recordPolicy(open)||s;
 const current=device&&one('SELECT status FROM devices WHERE tenant=? AND owner=? AND digest=?',u.tenant,u.id,hash(device));
 if(s.deviceRequired&&current?.status!=='approved')fail('An HR-approved browser is required.',403);
 if(s.attendanceMode==='onsite'){
  const la=d.lat??d.latitude,lo=d.lng??d.longitude,accuracy=d.accuracy;
  if(la==null||lo==null||accuracy==null)fail('Location is required at the moment of this punch.',422);
  const error=num(accuracy,0,50000);
  if(error>Math.min(s.radiusMeters,100)||distance(num(la,-90,90),num(lo,-180,180),s.siteLat,s.siteLng)+error>s.radiusMeters)fail('Location could not be verified within the site boundary. Request an exception.',422);
 }

 const at=now(),verification=s.attendanceMode==='onsite'?'site-verified':'flexible';
 if(a==='check-in'){
  if(open)fail('Already checked in.',409);
  const date=localDay(s.timezone,at);
  return attributedAdd(u,'attendance',u.name,'checked-in',{date,checkIn:at,checkOut:null,workedMinutes:null,verification,browserApproved:current?.status==='approved',policyRevision:activePolicy(u.tenant)?.seq??0},date);
 }
 if(!open)fail('No open check-in.',409);
 const old=JSON.parse(open.data);
 return change(u,open,'complete',{...old,checkOut:at,workedMinutes:Math.floor((Date.parse(at)-Date.parse(old.checkIn))/60000),checkoutVerification:verification});
}
function leaveDaysByYear(start,end,workweek){
 const years={};
 for(let day=new Date(start);day<=new Date(end);day.setUTCDate(day.getUTCDate()+1)){
  const year=day.toISOString().slice(0,4);
  years[year]=(years[year]||0)+(workweek.includes(day.getUTCDay())?1:0);
 }
 return years;
}
function leave(u,a,d,s){
 if(['request','create'].includes(a)){
  const start=dt(d.start),end=dt(d.end),type=txt(d.type||'Annual leave',70);
  if(end<start||Date.parse(end)-Date.parse(start)>366*86400000)fail('Select a valid leave range.');
  const daysByYear=leaveDaysByYear(start,end,s.workweek),days=Object.values(daysByYear).reduce((sum,n)=>sum+n,0);
  if(!days)fail('The range has no configured work days.');
  const match=one("SELECT id FROM records WHERE tenant=? AND module='leave' AND owner=? AND status IN ('pending','approved') AND json_extract(data,'$.start')<=? AND json_extract(data,'$.end')>=?",u.tenant,u.id,end,start);
  if(match)fail('An existing request overlaps these dates.',409);
  return attributedAdd(u,'leave',txt(d.title||type),'pending',{employee:u.name,start,end,type,days,daysByYear,policyRevision:activePolicy(u.tenant)?.seq??0},start,end);
 }
 const r=find(u,'leave',d.id);if(r.status!=='pending')fail('Only pending requests can be changed.',409);
 if(a==='cancel'){if(r.owner!==u.id)fail('Only the requester can cancel this request.',403);return change(u,r,'cancelled');}
 if(!['approve','reject'].includes(a))fail('Unsupported leave action.');
 access(u,'admin','manager');if(r.owner===u.id||!teamUser(u,r.owner))fail('A separate authorized approver is required.',403);
 const x=JSON.parse(r.data);
 if(a==='approve')shifts.checkLeaveApproval(u,r.owner,x.start,x.end);
 if(a==='approve'&&x.type.toLowerCase().includes('annual')){
  const policy=recordPolicy(r)||s;
  const allocation=(row,data)=>{
   if(data.daysByYear)return data.daysByYear;
   if(data.start.slice(0,4)===data.end.slice(0,4))return {[data.start.slice(0,4)]:data.days};
   const estimated=leaveDaysByYear(data.start,data.end,(recordPolicy(row)||s).workweek);
   // A legacy record without a reconstructible split must not undercharge either year.
   return Object.values(estimated).reduce((sum,n)=>sum+n,0)===data.days
    ?estimated:Object.fromEntries(Object.keys(estimated).map(year=>[year,data.days]));
  };
  const requested=allocation(r,x), used={};
  const approved=all("SELECT * FROM records WHERE tenant=? AND module='leave' AND owner=? AND status='approved' AND json_extract(data,'$.start')<=? AND json_extract(data,'$.end')>=? AND lower(json_extract(data,'$.type')) LIKE '%annual%'",u.tenant,r.owner,x.end.slice(0,4)+'-12-31',x.start.slice(0,4)+'-01-01');
  for(const row of approved)for(const [year,n] of Object.entries(allocation(row,JSON.parse(row.data))))used[year]=(used[year]||0)+n;
  if(Object.entries(requested).some(([year,n])=>n>0&&(used[year]||0)+n>policy.leaveDays))fail('The request exceeds the configured annual allowance.',409);
 }
 return change(u,r,a==='approve'?'approved':'rejected');
}
function payroll(u,a,d,s){
 access(u,'admin');if(['calculate','create'].includes(a)){
  const currency=txt(d.currency||s.currency,3).toUpperCase(),period=txt(d.period||localDay(s.timezone).slice(0,7),7);
  if(!Intl.supportedValuesOf('currency').includes(currency)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))fail('Check currency and period.');
  const decimal=new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits,m=10**decimal;
  const baseMinor=Math.round(num(d.base,0,1e8)*m),allowanceMinor=Math.round(num(d.allowances??0,0,1e8)*m),deductionMinor=Math.round(num(d.deductions??0,0,1e8)*m),netMinor=baseMinor+allowanceMinor-deductionMinor;
  if(netMinor<0)fail('Deductions exceed earnings.');
  const employeeId=d.employeeId?find(u,'employees',d.employeeId).id:null;
  return add(u.tenant,'payroll',u.id,txt(d.title||'Payroll estimate'),'draft',{base:baseMinor/m,allowances:allowanceMinor/m,deductions:deductionMinor/m,net:netMinor/m,baseMinor,allowanceMinor,deductionMinor,netMinor,currency,period,employeeId,estimateOnly:true,policyRevision:activePolicy(u.tenant)?.seq??0});
 }
 const r=find(u,'payroll',d.id);
 if(a==='approve'&&r.status==='draft')return change(u,r,'approved');
 if(a==='lock'&&r.status==='approved')return change(u,r,'locked');
 fail('Only draft estimates can be approved and approved estimates locked.',409);
}
function edit(u,m,a,d,passwordDigest){
 access(u,'admin');
 const f=Object.create(null);
 if(m==='employees'){for(const k of profileFields)if(Object.hasOwn(d,k))f[k]=profileValue(k,d[k],txt,fail);}
 for(const k of fields[m].split(' ')){
  if(!Object.hasOwn(d,k))continue;
  const v=d[k];
  if(m==='blog'&&k==='articleBody'){
   if(typeof v!=='string'||v.trim().length>6000||Array.from(v).some(c=>c.charCodeAt(0)<32&&!['\n','\r','\t'].includes(c)))fail('Article must be plain text up to 6,000 characters.',422);
   f[k]=v.trim().replace(/\r\n?/g,'\n');
  }else if(v===null||v==='')f[k]='';
  else if(k==='email')f[k]=em(v);
  else if(m==='employees'&&k==='managerId')f[k]=organisation.manager(u,a==='update'?d.id:null,v);
  else if(["hireDate","startDate","date","due","dueDate","expiry"].includes(k))f[k]=dt(v);
  else if(['capacity','progress'].includes(k))f[k]=num(v,0,k==='capacity'?100000:100);
  else if(k==='checklist'&&Array.isArray(v))f[k]=v.slice(0,30).map(x=>txt(x,120));
  else f[k]=txt(v,k==='notes'?600:120);
 }
 const status=(x,otherwise)=>{
  const value=x===undefined||x===''?otherwise:txt(x,32);
  if(m==='blog'&&!['draft','published'].includes(value))fail('Choose Draft or Published.',422);
  return value;
 };
 const validateBlog=(status,data)=>{if(m==='blog'&&status==='published'&&!data.articleBody)fail('Add article text before publishing.',422);};
 if(d.status==='archived')fail('Use the archive action.');
 if(a==='create'){
  const owner=(m==='skills'||m==='lifecycle')&&d.ownerId?one('SELECT id FROM users WHERE tenant=? AND id=?',u.tenant,txt(d.ownerId,64))?.id??null:null;
  const next=status(d.status,m==='employees'?'active':m==='blog'?'draft':'planned');
  if(m==='blog'){
   if(one("SELECT count(*) AS n FROM records WHERE tenant=? AND module='blog' AND status!='archived'",u.tenant).n>=50)fail('Archive an existing article before adding another. Workspace limit is 50.',409);
   if(one("SELECT count(*) AS n FROM records WHERE module='blog'").n>=2000)fail('The pilot article budget is full.',409);
  }
  validateBlog(next,f);
  return add(u.tenant,m,owner,txt(d.title??(m==='employees'?(f.nameEn||f.nameAr):null)),next,f);
 }
 const r=find(u,m,d.id);
 if(a==='archive'){
  if(m==='employees'&&legalEntities.employeeOpen(u.tenant,r.id,JSON.parse(one('SELECT settings FROM workspaces WHERE id=?',u.tenant).settings)))fail('End or cancel active and scheduled position assignments before archiving this employee.',409);
  if(m==='employees'&&one('SELECT id FROM org_departments WHERE tenant=? AND lead_employee_id=? AND archived_at IS NULL',u.tenant,r.id))fail('Replace this employee as department lead before archiving.',409);
  if(m==='employees'&&one("SELECT 1 FROM records e JOIN users u ON u.tenant=e.tenant AND u.id=json_extract(e.data,'$.managerId') WHERE e.tenant=? AND e.module='employees' AND e.status!='archived' AND u.employee_id=? LIMIT 1",u.tenant,r.id))fail('Reassign this employee’s direct reports before archiving.',409);
  if(m==='employees'&&one('SELECT u.id FROM users u WHERE u.tenant=? AND u.employee_id=? AND NOT EXISTS (SELECT 1 FROM account_disables a WHERE a.tenant=u.tenant AND a.user_id=u.id)',u.tenant,r.id))fail('Deactivate this employee’s login before archiving.',409);
  if(m==='blog'){
   run('DELETE FROM blog_covers WHERE tenant=? AND article_id=?',u.tenant,r.id);
   return change(u,r,'archived');
  }
  if(m==='events')run('DELETE FROM event_covers WHERE tenant=? AND event_id=?',u.tenant,r.id);
  if(m==='employees')run('DELETE FROM employee_photos WHERE tenant=? AND employee_id=?',u.tenant,r.id);
  return change(u,r,'archived');
 }
 if(a==='update'){const prior=JSON.parse(r.data);if(m==='employees'&&prior.departmentId&&Object.hasOwn(f,'department')&&f.department!==prior.department)fail('Change managed department assignments in Departments.',409);const next=status(d.status,r.status),data={...prior,...f};validateBlog(next,data);return change(u,r,next,data,d.title===undefined?r.title:txt(d.title));}
 if(a==='set-password'&&m==='employees'){
  const target=profiles.accountToReset(u,r.id);
  if(!passwordDigest)fail('A new password is required.');
  run('UPDATE users SET password=? WHERE tenant=? AND id=?',passwordDigest,u.tenant,target);
  run('DELETE FROM sessions WHERE user=?',target);
  return r.id;
 }
 if(a==='invite'&&m==='employees'){
  const address=em(d.email),role=d.role||'employee';
  if(!['manager','employee'].includes(role))fail('Only employee or manager roles may be issued.');
  if(one('SELECT id FROM users WHERE email=? OR (tenant=? AND employee_id=?)',address,u.tenant,r.id))fail('This employee or email already has an account.',409);
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',id(),u.tenant,address,r.title,role,passwordDigest,r.id);return r.id;
 }
 fail('Unsupported record action.');
}
const workforce=buildWorkforce({access,txt,dt,num,em,fail,add,change,find,one,localDay,team,teamUser});
function action(req,res,u,w,m,a,d,passwordDigest){
 if(Date.parse(w.trial_ends)<=Date.now())fail('Trial ended. Workspace is read-only.',402);
 const s=JSON.parse(w.settings);let x;
 if(m==='legal-entity-access')x=legalEntityAccess.act(u,w,a,d);
 else if(m==='legal-entities'){x=legalEntities.act(u,w,a,d);if(a==='archive-entity')legalEntityAccess.retireForEntity(u,x);}
 else if(m==='workflow')x=enterpriseWorkflows.act(u,a,d);
 else if(m==='organisation')x=organisation.act(u,a,d);
 else if(m==='workspace-access')x=workspaceAccess.act(u,a,d);
 else if(m==='employees'&&a==='offboard-access'){
  access(u,'admin');
  if(d.confirm!==true)fail('Confirm the immediate access cutoff.',409);
  const employee=find(u,'employees',d.id);
  if(employee.status==='archived')fail('Employee is already archived.',409);
  const linked=all('SELECT id FROM users WHERE tenant=? AND employee_id=? LIMIT 2',u.tenant,employee.id);
  if(linked.length!==1)fail('Select an employee with one linked login.',409);
  const target=accounts.act(u,'deactivate',{id:linked[0].id});
  legalEntityAccess.retireForAccount(u,target);
  workspaceAccess.retire(u,target);
  run("UPDATE devices SET status='revoked',updated=? WHERE tenant=? AND owner=? AND status!='revoked'",now(),u.tenant,target);
  // Account reviewers need the cutoff without seeing lifecycle notes or employee records.
  run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',u.tenant,id(),u.id,'users','offboard-access',target,now());
  x=add(u.tenant,'lifecycle',null,'Offboarding: access revoked','completed',{
   employee:employee.title,employeeId:employee.id,stage:'Offboarding',
   notes:'Login, sessions, scoped access and browser approvals were revoked. Review duties, devices and final settlement separately.'
  });
  m='lifecycle';
 }
 else if(m==='users'){
  x=accounts.act(u,a,d);
  if(a==='deactivate'||a==='set-role'){legalEntityAccess.retireForAccount(u,x);workspaceAccess.retire(u,x);}
 }
 else if(m==='settings'){
  access(u,'admin');
  if(a==='update'){
   const next=validSettings(s,d), r=activePolicy(u.tenant);
   x=savePolicy(u,s,next,r?{country:r.country,version:r.pack}:manualPack,'override');
  }else if(a==='activate-policy'){
   const latest=one('SELECT * FROM workspaces WHERE id=?',u.tenant);
   const p=policyPreview(u,latest,d);
   if(d.confirm!==true||typeof d.token!=='string'||!equal(p.token,d.token))fail('Review the latest policy change before applying it.',409);
   x=savePolicy(u,p.old,p.next,p.pack,'activation');
  }else fail('Unsupported settings action.');
 }else if(['attendance','devices','reports'].includes(m)){m='attendance';x=attendance(req,res,u,a,d,s);}
 else if(['leave','vacations'].includes(m)){m='leave';x=leave(u,a,d,s);}
 else if(['payroll','salary'].includes(m)){m='payroll';x=payroll(u,a,d,s);}
 else if(m==='academy'&&isLearningAction(a)){if(!canLearn(req))fail('Not found.',404);x=learning.act(u,a,d);}
 else if(workforceModules.includes(m))x=workforce(u,m,a,d,s);
 else if(Object.hasOwn(fields,m))x=edit(u,m,a,d,passwordDigest);
 else fail('Unknown module.',404);
 if(m!=='attendance'||a!=='resolve-exception'||d.approved===true)enterpriseWorkflows.handoff(u,m,a,x);
 run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',u.tenant,id(),u.id,m,m==='users'&&a==='set-role'?'set-role:'+d.role:m==='workspace-access'?a+':'+d.capability:a,x,now());
}
function seed(){
 if(!DEMO||one('SELECT id FROM workspaces WHERE id=?','demo'))return;
 tx(()=>{
  run('INSERT INTO workspaces VALUES(?,?,?,?,?)','demo','Northstar Studio (fictional)',JSON.stringify(cfg),'2099-01-01T00:00:00Z','demo');
  const t='demo',admin='demo-admin',manager='demo-manager',employee='demo-employee',example='ArrowHR-Demo!2026';
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',admin,t,'demo@arrowhr.example','Lina Morgan','admin',pwd(example),'E001');
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',manager,t,'manager@arrowhr.example','Omar Haddad','manager',pwd(example),'E002');
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',employee,t,'employee@arrowhr.example','Maya Faris','employee',pwd(example),'E003');
  const names=[['Lina Morgan','People','People Operations Lead'],['Omar Haddad','Operations','Operations Manager'],['Maya Faris','Design','Product Designer'],['Noah Patel','Engineering','Platform Engineer'],['Sara Amin','Finance','Finance Partner'],['Alex Chen','Customer Success','Client Services Lead']];
  names.forEach(([name,department,position],i)=>add(t,'employees',i<3?[admin,manager,employee][i]:null,name,'active',{department,position,location:i%2?'Hybrid':'Cairo',employmentType:'Full time',hireDate:'2026-10-01',startDate:'2026-10-01',managerId:i===2?manager:'',email:name.toLowerCase().replace(' ','.')+'@example.test'},'E00'+(i+1)));
  const day=(ahead)=>{const d=new Date();d.setUTCDate(d.getUTCDate()+ahead);return d.toISOString().slice(0,10);};
  for(let i=0;i<5;i++)add(t,'attendance',i%2?manager:employee,i%2?'Omar Haddad':'Maya Faris','complete',{date:day(-i),checkIn:day(-i)+'T07:03:00Z',checkOut:day(-i)+'T15:03:00Z',workedMinutes:480-i*12,verification:i%2?'site-verified':'flexible'});
  add(t,'leave',employee,'Year-end break','pending',{employee:'Maya Faris',start:day(8),end:day(10),type:'Annual leave',days:3});
  add(t,'leave',employee,'Winter holiday','approved',{employee:'Maya Faris',start:day(15),end:day(16),type:'Annual leave',days:2});
  add(t,'leave',manager,'Personal appointment','rejected',{employee:'Omar Haddad',start:day(6),end:day(6),type:'Personal leave',days:1});
  add(t,'payroll',admin,'Operations monthly estimate','draft',{period:day(0).slice(0,7),base:42000,allowances:2700,deductions:1100,net:43600,currency:'EGP',estimateOnly:true});
  add(t,'payroll',admin,'Design monthly estimate','approved',{period:day(0).slice(0,7),base:38000,allowances:2100,deductions:550,net:39550,currency:'EGP',estimateOnly:true});
  for(const [m,title,status,data] of [
   ['academy','Data privacy essentials','active',{track:'Compliance',category:'Compliance',duration:'45 minutes',trainer:'People Operations',progress:65}],
   ['academy','Manager foundations','planned',{track:'Leadership',category:'Leadership',duration:'2 hours',progress:20}],
   ['academy','Accessible design workshop','complete',{track:'Design',category:'Design',duration:'90 minutes',progress:100}],
   ['events','Quarterly all-hands','scheduled',{date:day(9),location:'Cairo HQ',capacity:120,organizer:'Leadership'}],
   ['events','Hiring panel workshop','scheduled',{date:day(14),location:'Remote',capacity:24,organizer:'People Operations'}],
   ['lifecycle','Maya’s 30-day check-in','in progress',{employee:'Maya Faris',stage:'Onboarding',due:day(5),dueDate:day(5),owner:'Lina Morgan',checklist:['Manager introduction','Laptop setup','30-day review']}],
   ['lifecycle','Access review','planned',{employee:'Omar Haddad',stage:'Role change',due:day(12),dueDate:day(12),owner:'People Operations'}],
   ['projects','People analytics rollout','in progress',{owner:'Lina Morgan',due:day(19),dueDate:day(19),team:'People',progress:65,milestone:'Validate baseline'}],
   ['projects','Hiring plan refresh','planned',{owner:'Omar Haddad',due:day(23),dueDate:day(23),team:'Operations',progress:20}],
   ['skills','Stakeholder facilitation','verified',{employee:'Maya Faris',skill:'Stakeholder facilitation',level:'Advanced',evidence:'Workshop assessment'}],
   ['skills','Payroll reconciliation','active',{employee:'Omar Haddad',skill:'Payroll reconciliation',level:'Intermediate',evidence:'Training completion'}]
  ])add(t,m,['lifecycle','skills'].includes(m)?(data.employee==='Omar Haddad'?manager:employee):null,title,status,data);
  run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',t,id(),admin,'workspace','demo-seeded',null,now());
 });
}
seed();
if(switchFixture&&DEMO&&!hostedPilot) switcher=workspaceSwitchPreview({db,all,one,run,tx,cfg,add,pwd,random,hash,id,now,fail});
function json(res,status,x){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Robots-Tag','noindex, nofollow');
 res.writeHead(status);return res.end(JSON.stringify(x));
}
async function body(req,max=24000){
 if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']||'')))fail('Use application/json.',415);
 let chunks=[],length=0;
 for await(const part of req){length+=part.length;if(length>max)fail('Request is too large.',413);chunks.push(part);}
 try{const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(x&&typeof x==='object'&&!Array.isArray(x))return x;}catch{}
 fail('Expected a JSON object.');
}
function expectedOrigin(req){
 if(originOverride)return new URL(originOverride).origin;
 if(!req.headers.host||!/^([\w.-]+|\[[\da-f:]+\])(?::\d+)?$/i.test(req.headers.host))fail('Invalid Host.',400);
 return (req.socket.encrypted?'https://':'http://')+req.headers.host;
}
const documentPilot=makeDocumentPilot({bucket:documentsBucket,quarantine:documentsQuarantine,all,one,run,tx,fail,now,id,json,allowed:documentsAllowed,mimeFixture:documentsMimeFixture,hosted:documentsHosted});
async function api(req,res,path){
 const [u,w]=getSession(req);
 if(path.startsWith('/api/workspace-preview/')){
  if(!switcher||!localDemo(req))fail('Not found.',404);
  if(!u)fail('Sign in to continue.',401);
  if(path==='/api/workspace-preview/memberships'&&req.method==='GET')return json(res,200,switcher.details(u));
  if(req.method!=='POST')fail('Method not allowed.',405);
  if(req.headers.origin!==expectedOrigin(req))fail('Only same-origin requests are accepted.',403);
  const d=await body(req,2048),[current]=getSession(req);
  if(!current||current.id!==u.id)fail('Sign in to continue.',401);
  if(path==='/api/workspace-preview/invitation'){
   rate(req,'workspace-preview-invitation',60);
   return json(res,200,tx(()=>switcher.manage(current,d)));
  }
  if(path==='/api/workspace-preview/prove'){
   rate(req,'workspace-preview-proof',40);
   return json(res,200,tx(()=>switcher.prove(current,d,hash(jar(req).arrow_hr))));
  }
  if(path==='/api/workspace-preview/accept'){
   rate(req,'workspace-preview-accept',60);
   return json(res,200,tx(()=>switcher.accept(current,d)));
  }
  if(path!=='/api/workspace-preview/switch'||Object.keys(d).length!==1)fail('Not found.',404);
  const next=random(), seconds=tx(()=>switcher.switch(current,hash(jar(req).arrow_hr),txt(d.workspace,64),hash(next)));
  cookie(req,res,'arrow_hr',next,Math.max(0,seconds));
  return json(res,200,{ok:true});
 }
 if(path==='/api/employee-documents'||path.startsWith('/api/employee-documents/')){
  return documentPilot.handle({req,res,u,w,path,query:new URL(req.url,expectedOrigin(req)).searchParams,session:()=>getSession(req),expectedOrigin:expectedOrigin(req),rate});
 }
 if(req.method==='GET'){
  if(path==='/api/learning'){
   if(!canLearn(req))fail('Not found.',404);
   if(!u)fail('Sign in to continue.',401);
   const page=new URL(req.url,expectedOrigin(req)).searchParams.get('page');
   return json(res,200,learning.list(u,page===null?1:Number(page)));
  }
   if(path==='/api/blog-cover'||path==='/api/event-cover'||path==='/api/employee-photo'){
   if(!u)fail('Sign in to continue.',401);
   const event=path==='/api/event-cover',blog=path==='/api/blog-cover';
   const x=new URL(req.url,expectedOrigin(req)).searchParams.get('id'),r=find(u,event?'events':blog?'blog':'employees',x);
   if(blog&&u.role!=='admin'&&r.status!=='published')fail('Photo not found.',404);
   if(!event&&!blog&&r.id!==u.employee_id&&!team(u,r.id))fail('Photo not found.',404);
   const image=one(event?'SELECT mime,base64 FROM event_covers WHERE tenant=? AND event_id=?':blog?'SELECT mime,base64 FROM blog_covers WHERE tenant=? AND article_id=?':'SELECT mime,base64 FROM employee_photos WHERE tenant=? AND employee_id=?',u.tenant,r.id);
   if(!image)fail('Photo not found.',404);
   res.setHeader('Content-Type',image.mime);res.setHeader('Cache-Control','private, no-store');
   res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('X-Robots-Tag','noindex, nofollow');res.writeHead(200);return res.end(Buffer.from(image.base64,'base64'));
  }
  if(path==='/api/session')return json(res,200,{user:user(u),workspace:org(w,u),demo:localDemo(req),pilotInvite:hostedPilot,documentPilot:documentPilot.canUse(req,u,w),documentMimeFixture:documentsMimeFixture,documentHosted:documentsHosted,...(u&&switcher?{workspaceSwitchPreview:true}:{}),...(u?{entityAccess:legalEntityAccess.capabilities(u,w)}:{})});
  if(path==='/api/legal-entities'||path==='/api/legal-entity-access'){
   if(!u)fail('Sign in to continue.',401);
   const search=new URL(req.url,expectedOrigin(req)).searchParams;
   return json(res,200,path==='/api/legal-entity-access'?legalEntityAccess.list(u,w,search):legalEntities.list(u,w,search,legalEntityAccess.assigned(u,w)));
  }
  if(path==='/api/workflow-tasks'||path==='/api/workflow-assignees'){
   if(!u)fail('Sign in to continue.',401);
   const search=new URL(req.url,expectedOrigin(req)).searchParams;
   return json(res,200,path==='/api/workflow-tasks'?enterpriseWorkflows.list(u,search):enterpriseWorkflows.listAssignees(u,search));
  }
  if(path==='/api/shifts'){
   if(!u)fail('Sign in to continue.',401);
   return json(res,200,shifts.list(u,w,new URL(req.url,expectedOrigin(req)).searchParams));
  }
  if(path==='/api/workforce-analytics'){
   const query=new URL(req.url,expectedOrigin(req)).searchParams;
   const result=workforceAnalytics({u,query,dt,all,one,today:u?localDay(JSON.parse(w.settings).timezone):null,fail});
   if(!Object.hasOwn(result,'csv'))return json(res,200,result);
   res.setHeader('Content-Type','text/csv; charset=utf-8');
   res.setHeader('Content-Disposition','attachment; filename="arrow-hr-workforce-analytics.csv"');
   res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
   res.writeHead(200);return res.end(result.csv);
  }
  if(path==='/api/attendance-register'||path==='/api/leave-register'){
   if(!u)fail('Sign in to continue.',401);
   return json(res,200,workforceRegister(u,path==='/api/attendance-register'?'attendance':'leave',new URL(req.url,expectedOrigin(req)).searchParams));
  }
  if(path==='/api/employees'){if(!u)fail('Sign in to continue.',401);return json(res,200,employeeDirectory(u,new URL(req.url,expectedOrigin(req)).searchParams));}
  if(path==='/api/payroll-review'||path==='/api/access-audit'){
   if(!u)fail('Sign in to continue.',401);
   return json(res,200,workspaceAccess.report(u,path.slice(5),new URL(req.url,expectedOrigin(req)).searchParams));
  }
  if(path==='/api/users'){
   if(!u)fail('Sign in to continue.',401);
   const search=new URL(req.url,expectedOrigin(req)).searchParams;
   return json(res,200,accounts.list(u,{page:search.has('page')?Number(search.get('page')):1,q:search.get('q')??''}));
  }
  if(path==='/api/state'){if(!u)fail('Sign in to continue.',401);return json(res,200,state(u,w,req));}
  return json(res,404,{error:'Not found.'});
 }
 if(req.method!=='POST')fail('Method not allowed.',405);
 if(req.headers.origin!==expectedOrigin(req))fail('Only same-origin requests are accepted.',403);
 if(path==='/api/shifts'){
  if(!u)fail('Sign in to continue.',401);
  access(u,'admin');
  const d=await body(req,8192),[current,workspace]=getSession(req);
  if(!current||current.id!==u.id||current.tenant!==u.tenant)fail('Sign in to continue.',401);
  rate(req,'shift-write',90);
  const shiftId=tx(()=>{
   const x=shifts.act(current,workspace,d);
   run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',current.tenant,id(),current.id,'shifts',d.action,x,now());
   return x;
  });
  return json(res,d.action==='assign'?201:200,{id:shiftId});
 }
 if(path==='/api/event-cover'||path==='/api/blog-cover'){
  const blog=path==='/api/blog-cover',coverModule=blog?'blog':'events',table=blog?'blog_covers':'event_covers',column=blog?'article_id':'event_id';
  if(!u)fail('Sign in to continue.',401);
  access(u,'admin');
  const d=await body(req,photoRequestLimit),[current,workspace]=getSession(req);
  if(!current||current.id!==u.id||current.tenant!==u.tenant)fail('Sign in to continue.',401);
  access(current,'admin');
  if(Date.parse(workspace.trial_ends)<=Date.now())fail('Trial ended. Workspace is read-only.',402);
  rate(req,coverModule+'-cover',60);
  tx(()=>{
   const r=find(current,coverModule,d.id),p=JSON.parse(r.data);
   if(d.remove===true){
    run('DELETE FROM '+table+' WHERE tenant=? AND '+column+'=?',current.tenant,r.id);
    delete p.hasCover;delete p.coverUpdatedAt;
   }else{
    if(!one('SELECT 1 FROM '+table+' WHERE tenant=? AND '+column+'=?',current.tenant,r.id)){
     if(one('SELECT count(*) AS n FROM '+table+' WHERE tenant=?',current.tenant).n>=25)fail('Workspace has reached its 25 cover limit for this module. Remove an existing cover first.',409);
     if(one('SELECT count(*) AS n FROM '+table).n>=300)fail('The pilot cover budget for this module is full.',409);
    }
    const {mime,base64}=normalizePhoto(d,fail);
    run('INSERT INTO '+table+' VALUES(?,?,?,?) ON CONFLICT(tenant,'+column+') DO UPDATE SET mime=excluded.mime,base64=excluded.base64',current.tenant,r.id,mime,base64);
    p.hasCover=true;p.coverUpdatedAt=now();
   }
   change(current,r,r.status,p);
   run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',current.tenant,id(),current.id,coverModule,d.remove===true?'remove-cover':'upload-cover',r.id,now());
  });
  return json(res,200,{ok:true});
 }
 if(path==='/api/employee-photo'){
  if(!u)fail('Sign in to continue.',401);
  access(u,'admin');
  if(Date.parse(w.trial_ends)<=Date.now())fail('Trial ended. Workspace is read-only.',402);
  const d=await body(req,photoRequestLimit), [current,workspace]=getSession(req);
  if(!current||current.id!==u.id)fail('Sign in to continue.',401);
  access(current,'admin');
  rate(req,'employee-photo',60);
  tx(()=>{
   const r=find(current,'employees',d.id);
   change(current,r,r.status,profiles.putPhoto(current,r,d));
   run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',current.tenant,id(),current.id,'employees',d.remove===true?'remove-photo':'upload-photo',r.id,now());
  });
  return json(res,200,d.view==='directory'?directoryShell(current,workspace,req):state(current,workspace,req));
 }
 const d=await body(req);
 if(path==='/api/login'){
  rate(req,'login',30);const address=em(d.email),secret=d.password;
  if(typeof secret!=='string'||secret.length>128)fail('Invalid email or password.',401);
  const lookup=()=>one('SELECT u.* FROM users u WHERE u.email=? AND NOT EXISTS (SELECT 1 FROM account_disables a WHERE a.tenant=u.tenant AND a.user_id=u.id)',address);
  const initial=lookup();
  const ok=await check(secret,initial?.password);
  const account=lookup();
  const ws=account&&one('SELECT * FROM workspaces WHERE id=?',account.tenant);
  if(!ok||!account||account.id!==initial?.id||account.password!==initial.password||!ws||(!localDemo(req)&&ws.plan==='demo'))fail('Invalid email or password.',401);
  if(switcher&&!switcher.allowsLogin(account))fail('Invalid email or password.',401);
  tx(()=>{
   if(switcher&&account.id==='demo-admin')switcher.reset(account.id);
   session(req,res,account,d.remember===true);
  });return json(res,200,d.view==='directory'?directoryShell(account,ws,req):state(account,ws,req));
 }
 if(path==='/api/logout'){
  run('DELETE FROM sessions WHERE token=?',hash(jar(req).arrow_hr||''));
  cookie(req,res,'arrow_hr','',0);return json(res,200,{ok:true});
 }
 if(path==='/api/trial'){
  rate(req,'trial',8);
  let invite=null;
  if(!localDemo(req)){
   if(!hostedPilot||!req.socket.encrypted)fail('Self-serve signup is not available on this deployment.',403);
   invite=hash(typeof d.invite==='string'?d.invite.trim().slice(0,128):'');
   if(!inviteHashes.some(h=>equal(invite,h))||one('SELECT v FROM config WHERE k=?','claim:'+invite))
    fail('A valid, unused pilot invitation is required.',403);
  }
  const name=txt(d.name),company=txt(d.company),email=em(d.email),pw=pass(d.password);
  if(one('SELECT id FROM users WHERE email=?',email))fail('This email already has an account.',409);
  const t=id(),x=id(),employee=id(),secret=await digestPassword(pw);
  tx(()=>{
   if(invite){
    if(one('SELECT v FROM config WHERE k=?','claim:'+invite))fail('This pilot invitation has already been used.',409);
    run('INSERT INTO config VALUES(?,?)','claim:'+invite,now());
   }
   run('INSERT INTO workspaces VALUES(?,?,?,?,?)',t,company,JSON.stringify(cfg),trialEnd(),'trial');
   run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',x,t,email,name,'admin',secret,employee);
   add(t,'employees',x,name,'active',{email,position:'Workspace administrator'},employee);
   session(req,res,{id:x});
  });
  return json(res,201,state(one('SELECT * FROM users WHERE id=?',x),one('SELECT * FROM workspaces WHERE id=?',t),req));
 }
 if(path==='/api/action'){
  if(!u)fail('Sign in to continue.',401);
  const m=txt(d.module,40),a=txt(d.action,40),data=d.data||{};
  if(Array.isArray(data)||typeof data!=='object')fail('Expected an action data object.');
  if(getSession(req)[0]?.id!==u.id)fail('Sign in to continue.',401);
  if(m==='workflow'&&a==='preview-settings')return json(res,200,enterpriseWorkflows.preview(u,data));
  if(m==='settings'&&a==='preview-policy'){
   const {pack,changes,token}=policyPreview(u,w,data);
   return json(res,200,{pack,changes,token});
  }
  let passwordDigest;
  if(m==='employees'&&['invite','set-password'].includes(a)){
   access(u,'admin');
   if(a==='set-password'){rate(req,'employee-password',20);profiles.accountToReset(u,find(u,'employees',data.id).id);}
   passwordDigest=await digestPassword(pass(data.password));
  }
  const [current,workspace]=getSession(req);
  if(!current||current.id!==u.id)fail('Sign in to continue.',401);
  tx(()=>action(req,res,current,workspace,m,a,data,passwordDigest));
  const latestWorkspace=one('SELECT * FROM workspaces WHERE id=?',current.tenant);return json(res,200,d.view==='directory'?directoryShell(current,latestWorkspace,req):state(current,latestWorkspace,req));
 }
 return json(res,404,{error:'Not found.'});
}
return {api,json,fail,expectedOrigin};
}
