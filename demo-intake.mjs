import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';

const DAY=86400000, RETENTION=90*DAY;
const HEADERS={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
class IntakeError extends Error{
 constructor(status,code,message){super(message);this.status=status;this.code=code;}
}
const fail=(status,code,message)=>{throw new IntakeError(status,code,message)};
const json=(body,status=200)=>Response.json(body,{status,headers:HEADERS});
function enabled(token){return typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);}
function authorize(request,token){
 const input=request.headers.get('authorization');
 if(!input||input.length!==71||!/^Bearer [a-f0-9]{64}$/.test(input))return false;
 return timingSafeEqual(Buffer.from(input.slice(7),'ascii'),Buffer.from(token,'ascii'));
}
async function readJson(request){
 if(request.headers.get('content-type')?.split(';')[0]?.trim()!=='application/json')fail(415,'INVALID','Use the demo request form.');
 if(Number(request.headers.get('content-length'))>4096)fail(413,'TOO_LARGE','The request is too large.');
 const reader=request.body?.getReader();
 if(!reader)fail(400,'INVALID','Missing request details.');
 const parts=[];let length=0;
 for(;;){
  const part=await reader.read();
  if(part.done)break;
  length+=part.value.byteLength;
  if(length>4096){await reader.cancel();fail(413,'TOO_LARGE','The request is too large.');}
  parts.push(part.value);
 }
 try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}
 catch{fail(400,'INVALID','Invalid request details.');}
}
function parse(x,now,requireConsent){
 if(!x||typeof x!=='object'||Array.isArray(x)||Reflect.ownKeys(x).some(k=>!['name','email','company','headcount','locale','website','country','companyWebsite','phone','preferredDate','preferredTime','timezone','consent'].includes(k)))
   fail(400,'INVALID','Check the request details.');
 const clean=(key,max)=>typeof x[key]==='string'?x[key].trim().normalize('NFC').slice(0,max+1):'';
 const name=clean('name',120),company=clean('company',120),email=clean('email',254).toLowerCase();
 const country=clean('country',80),companyWebsite=clean('companyWebsite',253),phone=clean('phone',24);
 const preferredDate=clean('preferredDate',10),preferredTime=clean('preferredTime',5),timezone=clean('timezone',64);
 let validZone=false, validWebsite=!companyWebsite, localToday, localTime;
 try{
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  validZone=/^[A-Za-z0-9_+\-/]+$/.test(timezone)&&timezone.length<=64;
  const parts=Object.fromEntries(fmt.formatToParts(new Date(now)).map(p=>[p.type,p.value]));
  localToday=parts.year+'-'+parts.month+'-'+parts.day;localTime=parts.hour+':'+parts.minute;
 }catch{}
 if(companyWebsite){
  try{const u=new URL(companyWebsite);validWebsite=companyWebsite.length<=253&&['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&u.hostname.includes('.');}catch{}
 }
 const when=Date.parse(preferredDate+'T00:00:00Z');
 const validDate=/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)&&Number.isFinite(when)&&new Date(when).toISOString().slice(0,10)===preferredDate&&(preferredDate>localToday||(preferredDate===localToday&&preferredTime>localTime))&&when<=Date.parse(localToday+'T00:00:00Z')+90*DAY;
 const headcount=typeof x.headcount==='number'?x.headcount:typeof x.headcount==='string'&&/^[1-9]\d{0,6}$/.test(x.headcount)?Number(x.headcount):NaN;
 if((requireConsent&&x.consent!==true)||(x.website!==undefined&&x.website!=='')||name.length<2||name.length>120||company.length<2||company.length>120||
   /[\u0000-\u001f\u007f]/.test(name+company)||email.length>254||!/^[-+.\w]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)||
   country.length<2||country.length>80||/[\u0000-\u001f\u007f]/.test(country)||!validWebsite||(phone&&!/^\+[1-9][0-9]{6,14}$/.test(phone))||
   !validDate||!validZone||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(preferredTime)||!Number.isSafeInteger(headcount)||headcount<1||headcount>1000000||!['en','ar'].includes(x.locale))
  fail(400,'INVALID','Check your name, work email, company and organisation size.');
 return {name,email,company,headcount,locale:x.locale,country,companyWebsite,phone,preferredDate,preferredTime,timezone};
}

export function makeDemoIntake({db,transaction,token,origin,clock=Date.now,schedule,mailer,requireMail=false}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS demo_request(
  id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,company TEXT NOT NULL,
  headcount INTEGER NOT NULL,locale TEXT NOT NULL,created INTEGER NOT NULL,
  country TEXT NOT NULL, company_website TEXT NOT NULL, phone TEXT NOT NULL,
  preferred_date TEXT NOT NULL, preferred_time TEXT NOT NULL, timezone TEXT NOT NULL,
  handled INTEGER
 );
 CREATE INDEX IF NOT EXISTS demo_request_recent ON demo_request(created DESC,id DESC);
 CREATE INDEX IF NOT EXISTS demo_request_email ON demo_request(email,created DESC);
 CREATE TABLE IF NOT EXISTS demo_mail_jobs(
  id TEXT NOT NULL, channel TEXT NOT NULL CHECK(channel IN ('team','customer')),
  attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  PRIMARY KEY(id,channel)
 );
 CREATE INDEX IF NOT EXISTS demo_mail_due ON demo_mail_jobs(status,due);
 CREATE TABLE IF NOT EXISTS demo_rate(bucket TEXT PRIMARY KEY,hits INTEGER NOT NULL,until_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS demo_rate_expiry ON demo_rate(until_at);
 `);
 const prune=(now=clock())=>{
  db.prepare('DELETE FROM demo_request WHERE created<=?').run(now-RETENTION);
  db.prepare('DELETE FROM demo_rate WHERE until_at<=?').run(now);
  db.prepare('DELETE FROM demo_mail_jobs WHERE NOT EXISTS (SELECT 1 FROM demo_request WHERE id=demo_mail_jobs.id)').run();
 };
 function rate(key,limit,expires){
  const r=db.prepare('SELECT hits FROM demo_rate WHERE bucket=?').get(key);
  if(r?.hits>=limit)fail(429,'RATE_LIMITED','Too many requests. Please try again later.');
  db.prepare('INSERT INTO demo_rate(bucket,hits,until_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1').run(key,expires);
 }
 function readonlyList(url){
  const requested=url.searchParams.get('limit')??'50';
  if(!/^\d{1,3}$/.test(requested))fail(400,'INVALID','Invalid limit.');
  const limit=Math.min(100,Math.max(1,Number(requested)));
  const anchor=url.searchParams.get('before');
  if(anchor&&!/^\d{1,15},[a-f0-9-]{36}$/.test(anchor))fail(400,'INVALID','Invalid cursor.');
  const [created,id]=anchor?.split(',')??['999999999999999','ffffffff-ffff-ffff-ffff-ffffffffffff'];
  const rows=db.prepare('SELECT id,name,email,company,headcount,locale,created,handled,country,company_website,phone,preferred_date,preferred_time,timezone FROM demo_request WHERE (created,id)<(?,?) ORDER BY created DESC,id DESC LIMIT ?').all(Number(created),id,limit+1);
  const more=rows.length>limit;if(more) rows.pop();
  for(const r of rows)r.mail=db.prepare('SELECT channel,status FROM demo_mail_jobs WHERE id=? ORDER BY channel').all(r.id);
  return {requests:rows,next:more?rows.at(-1).created+','+rows.at(-1).id:null};
 }
 async function deliver(){
  if(!mailer)return null;
  const now=clock();
  const jobs=db.prepare("SELECT id,channel FROM demo_mail_jobs WHERE status='pending' AND due<=? ORDER BY due,channel LIMIT 6").all(now);
  for(const job of jobs){
   const claimed=transaction(()=>{
    const current=db.prepare("SELECT attempts FROM demo_mail_jobs WHERE id=? AND channel=? AND status='pending' AND due<=?").get(job.id,job.channel,clock());
    if(!current)return null;
    const row=db.prepare('SELECT * FROM demo_request WHERE id=?').get(job.id);
    if(!row||current.attempts>=4||clock()-row.created>=20*60*60*1000){
     db.prepare("UPDATE demo_mail_jobs SET status='failed' WHERE id=? AND channel=?").run(job.id,job.channel);
     return null;
    }
    db.prepare("UPDATE demo_mail_jobs SET due=?,attempts=attempts+1 WHERE id=? AND channel=?").run(clock()+120000,job.id,job.channel);
    return {row,attempt:current.attempts+1};
   });
   if(!claimed)continue;
   try{
    await mailer(claimed.row,job.channel);
    db.prepare("UPDATE demo_mail_jobs SET status='accepted' WHERE id=? AND channel=?").run(job.id,job.channel);
   }catch(e){
    const failure=e?.permanent||claimed.attempt>=4;
    db.prepare('UPDATE demo_mail_jobs SET status=?,due=? WHERE id=? AND channel=?').run(failure?'failed':'pending',clock()+(3**claimed.attempt)*60000,job.id,job.channel);
   }
  }
  return db.prepare("SELECT MIN(due) AS due FROM demo_mail_jobs WHERE status='pending'").get()?.due??null;
 }
 return {
  prune,deliver, 
  fetch:async request=>{
   try{
    const url=new URL(request.url);
    if(origin&&url.origin!==origin)fail(403,'ORIGIN','This route is not available on this host.');
    const operator=url.pathname.startsWith('/api/demo-requests');
    if(!enabled(token)||(requireMail&&!mailer&&!operator)){if(operator)fail(404,'NOT_FOUND','Not found.');fail(503,'DEMO_UNAVAILABLE','Demo requests are temporarily unavailable.');}
    const now=clock();
    if(operator){
     if(!authorize(request,token))fail(404,'NOT_FOUND','Not found.');
     prune(now);
     if(request.method==='GET'&&url.pathname==='/api/demo-requests')return json(readonlyList(url));
     const match=url.pathname.match(/^\/api\/demo-requests\/([a-f0-9-]{36})$/);
     if(!match||!['PATCH','DELETE'].includes(request.method))fail(404,'NOT_FOUND','Not found.');
     const id=match[1];
     const present=db.prepare('SELECT handled FROM demo_request WHERE id=?').get(id);
     if(!present)fail(404,'NOT_FOUND','Not found.');
     if(request.method==='DELETE'){transaction(()=>{db.prepare('DELETE FROM demo_mail_jobs WHERE id=?').run(id);db.prepare('DELETE FROM demo_request WHERE id=?').run(id);});return new Response(null,{status:204,headers:HEADERS});}
     const handled=present.handled??now;
     db.prepare('UPDATE demo_request SET handled=? WHERE id=?').run(handled,id);
     return json({id,handled});
    }
    if(url.pathname!=='/api/demo-request'||request.method!=='POST')fail(405,'METHOD','Use the demo request form.');
    if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')fail(403,'ORIGIN','Submit this request on Arrow HR.');
    const data=parse(await readJson(request),now,requireMail);
    const ip=request.headers.get('CF-Connecting-IP')?.slice(0,64);
    const hour=Math.floor(now/3600000);
    const bucket=ip?createHmac('sha256',token).update(hour+'|'+ip).digest('hex'):null;
    const response=transaction(()=>{
     prune(now);
     if(bucket)rate('v1:'+bucket,8,(hour+1)*3600000);
     const existing=db.prepare('SELECT id FROM demo_request WHERE email=? AND created>? ORDER BY created DESC LIMIT 1').get(data.email,now-DAY);
     if(existing)return {id:existing.id,status:200};
     rate('global:'+hour,mailer?12:120,(hour+1)*3600000);
     if(mailer){const day=Math.floor(now/DAY);rate('email-day:'+day,24,(day+1)*DAY);}
     const id=randomUUID();
     db.prepare('INSERT INTO demo_request(id,name,email,company,headcount,locale,created,country,company_website,phone,preferred_date,preferred_time,timezone) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,data.name,data.email,data.company,data.headcount,data.locale,now,data.country,data.companyWebsite,data.phone,data.preferredDate,data.preferredTime,data.timezone);
     if(mailer)for(const channel of ['team','customer'])db.prepare('INSERT INTO demo_mail_jobs(id,channel,due) VALUES(?,?,?)').run(id,channel,now);
     return {id,status:201};
    });
    if(schedule)await schedule(mailer?now+1000:(hour+1)*3600000); 
    return json({id:response.id},response.status);
   }catch(e){return json({code:e.code??'UNAVAILABLE',error:e.status?e.message:'Could not save the request. Please try again.'},e.status??503);}
  }
 };
}
