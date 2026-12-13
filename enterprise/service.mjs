import { randomUUID } from 'node:crypto';

export class Fault extends Error { constructor(status,message){super(message);this.status=status} }
const fail=(status,message)=>{throw new Fault(status,message)};
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s.slice(0,4)>='2000'&&s.slice(0,4)<='2100'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s);
const list=async(db,sql,args=[]) => (await db.query(sql,args)).rows;
const one=async(...args)=>(await list(...args))[0];

export async function inTenant(database,actor,work){
 if(!actor?.tenant||!actor?.id)fail(401,'Sign-in required.');
 return database.transaction(async db=>{
  await db.query("select set_config('arrow.tenant',$1,true)",[actor.tenant]);
  const viewer=await one(db,`select p.id,p.name,p.title,p.manager,p.entity,m.role
    from person p join membership m on (m.tenant,m.person)=(p.tenant,p.id)
    where p.tenant=$1 and p.id=$2`,[actor.tenant,actor.id]);
  if(!viewer) fail(403,'Workspace membership required.');
  return work(db,viewer);
 });
}

export function view(database,actor,filters={}){
 return inTenant(database,actor,async(db,viewer)=>{
   const t=actor.tenant, id=viewer.id, role=viewer.role;
   const entity=typeof filters.entity==='string'?filters.entity.slice(0,48):'';
   const after=typeof filters.after==='string'?filters.after.slice(0,80):'';
   const q=typeof filters.q==='string'?filters.q.trim().slice(0,70):'';
   const workspace=await one(db,'select name from tenant where id=$1',[t]);
   const entities=await list(db,`select id,name,region,timezone from entity
     where tenant=$1 and ($2='hr' or id=$3 or exists(select 1 from person p where p.tenant=$1
      and p.entity=entity.id and $2='manager' and p.manager=$4)) order by name`,[t,role,viewer.entity,id]);
   const people=await list(db,`select p.id,p.name,p.title,e.name entity,e.region from person p
     join entity e on (p.tenant,p.entity)=(e.tenant,e.id)
     where p.tenant=$1 and ($2='hr' or p.id=$3 or ($2='manager' and p.manager=$3))
     and ($4='' or p.entity=$4) and p.id>$5 and ($6='' or strpos(lower(p.name||' '||p.title),lower($6))>0)
     order by p.id limit 26`,[t,role,id,entity,after,q]);
   const requests=await list(db,`select a.id,p.name,a.kind,a.starts::text,a.ends::text,a.state,a.version,
     a.person=$2 mine, ((a.state='manager' and a.approver=$2 and $3='manager')
     or (a.state='hr' and $3='hr' and a.approver<>$2)) and a.person<>$2 can_decide
     from absence a join person p on (a.tenant,a.person)=(p.tenant,p.id)
     where a.tenant=$1 and ($3='hr' or a.person=$2 or ($3='manager' and a.approver=$2))
     order by case when a.state in ('manager','hr') then 0 else 1 end, a.created desc,a.id limit 40`,[t,id,role]);
   const next=people.length>25?people[24].id:null;
   viewer.can_request=!!(await one(db,"select 1 from membership where tenant=$1 and person=$2 and role='manager'",[t,viewer.manager]));
   return {workspace,viewer,entities,people:people.slice(0,25),next,requests};
 });
}

export function submit(database,actor,input={}){
 return inTenant(database,actor,async(db,v)=>{
   const {starts,ends,kind}=input;
   if(!date(starts)||!date(ends)||starts>ends||(Date.parse(ends)-Date.parse(starts))/86400000>90||!['annual','unpaid'].includes(kind))
    fail(400,'Choose a valid date range (up to 91 days) and leave type.');
   const approver=await one(db,"select role from membership where tenant=$1 and person=$2",[actor.tenant,v.manager]);
   if(approver?.role!=='manager')fail(409,'No eligible line manager assigned.');
   // Lock one employee for overlapping-window validation, even before they have a request.
   await db.query("select pg_advisory_xact_lock(hashtext($1),hashtext($2))",[actor.tenant,v.id]);
   if(await one(db,`select 1 from absence where tenant=$1 and person=$2 and state not in ('declined','withdrawn')
       and starts<=$4::date and ends>=$3::date limit 1`,[actor.tenant,v.id,starts,ends]))fail(409,'Another request overlaps these dates.');
   const id=randomUUID();
   await db.query(`insert into absence(tenant,id,person,approver,kind,starts,ends) values($1,$2,$3,$4,$5,$6,$7)`,[actor.tenant,id,v.id,v.manager,kind,starts,ends]);
   await append(db,actor,id,null,'manager');
   return {id,state:'manager',version:1};
 });
}
const append=(db,actor,id,from,to)=>db.query('insert into audit(tenant,actor,request,from_state,to_state) values($1,$2,$3,$4,$5)',[actor.tenant,actor.id,id,from,to]);

export function decide(database,actor,id,input={}){
 return inTenant(database,actor,async(db,v)=>{
   if(!uuid(id)||!Number.isSafeInteger(input.version)||input.version<1||!['approve','decline','withdraw'].includes(input.action))fail(400,'Invalid decision.');
   const req=await one(db,`select person,approver,state,version from absence where tenant=$1 and id=$2`,[actor.tenant,id]);
   if(!req||(req.person!==v.id&&v.role!=='hr'&&!(v.role==='manager'&&req.approver===v.id)))fail(404,'Request not found.');
   if(req.version!==input.version||!['manager','hr'].includes(req.state))fail(409,'This request changed. Reload before trying again.');
   let next;
   if(input.action==='withdraw'){
    if(req.person!==v.id)fail(403,'Only the requester can withdraw.');
    next='withdrawn';
   }else{
    if(req.person===v.id||!((req.state==='manager'&&v.role==='manager'&&req.approver===v.id)||(req.state==='hr'&&v.role==='hr'&&req.approver!==v.id)))fail(403,'This stage is assigned to a different approver.');
    next=input.action==='decline'?'declined':req.state==='manager'?'hr':'approved';
   }
   const updated=await one(db,'update absence set state=$3,version=version+1 where tenant=$1 and id=$2 and version=$4 returning version',[actor.tenant,id,next,input.version]);
   if(!updated)fail(409,'This request changed. Reload before trying again.');
   await append(db,actor,id,req.state,next);
   return {id,state:next,version:updated.version};
 });
}

export function history(database,actor,id){
 return inTenant(database,actor,async(db,v)=>{
  if(!uuid(id))fail(404,'Request not found.');
  const a=await one(db,'select person,approver from absence where tenant=$1 and id=$2',[actor.tenant,id]);
  if(!a||(a.person!==v.id&&v.role!=='hr'&&!(v.role==='manager'&&a.approver===v.id)))fail(404,'Request not found.');
  return list(db,`select p.name, a.from_state,a.to_state,a.at from audit a join person p
    on (p.tenant,p.id)=(a.tenant,a.actor) where a.tenant=$1 and a.request=$2 order by a.id`,[actor.tenant,id]);
 });
}
