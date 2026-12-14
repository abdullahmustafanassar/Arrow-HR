import {randomUUID} from 'node:crypto';
import {Fault,inTenant} from './service.mjs';

const fail=(status,message)=>{throw new Fault(status,message)};
const rows=async(db,sql,args)=>(await db.query(sql,args)).rows;
const clean=(text,max,required=true)=>{
 if(typeof text!=='string'||text.trim().length>max||(required&&!text.trim()))fail(400,'Enter a valid value within the field limit.');
 return text.trim();
};
const scope=`(r.person=$2 OR $3='hr' OR ($3='manager' AND r.manager=$2 AND p.manager=$2))`;
export function talentView(database,actor,options={}){
 return inTenant(database,actor,async(db,v)=>{
  const args=[actor.tenant,v.id,v.role];
  const q=typeof options.q==='string'?options.q.trim().slice(0,80):'';
  const page=/^[0-9]{1,5}$/.test(options.page??'')?Number(options.page):0;
  const reviews=await rows(db,`select r.*,p.name,m.name manager_name,
    case when r.stage='complete' or r.person=$2 or $3='hr' or r.manager=$2 then r.reflection end visible_reflection
    from talent_review r join person p on (p.tenant,p.id)=(r.tenant,r.person)
    join person m on (m.tenant,m.id)=(r.tenant,r.manager)
    where r.tenant=$1 and ${scope} and ($4='' or strpos(lower(p.name||' '||r.cycle),lower($4))>0)
    order by r.created desc,r.id limit 21 offset $5`,[...args,q,page*20]);
  const eligible=v.role==='hr'&&q?await rows(db,`select p.id,p.name,e.name entity from person p join entity e on (e.tenant,e.id)=(p.tenant,p.entity)
   join membership m on (m.tenant,m.person)=(p.tenant,p.manager) and m.role='manager'
   where p.tenant=$1 and p.id<>p.manager and strpos(lower(p.name),lower($2))>0 order by p.name,p.id limit 25`,[actor.tenant,q]):[];
  return {canAssign:v.role==='hr',page,next:reviews.length>20,eligible,reviews:reviews.slice(0,20).map(({tenant,visible_reflection,...r})=>({
    ...r,reflection:visible_reflection,canSelf:r.stage==='self'&&r.person===v.id,
    canReview:r.stage==='manager'&&r.manager===v.id&&v.role==='manager',
    canDevelop:r.stage==='complete'&&r.person===v.id&&r.development&&!r.development_done
  }))};
 });
}
const audit=(db,actor,id,version,action)=>db.query('insert into talent_event(tenant,review,version,actor,action) values($1,$2,$3,$4,$5)',[actor.tenant,id,version,actor.id,action]);
export function assignReview(database,actor,input){
 return inTenant(database,actor,async(db,v)=>{
  if(v.role!=='hr')fail(403,'Only Group HR can assign reviews.');
  const [p]=await rows(db,`select p.id,p.manager from person p join membership m on (m.tenant,m.person)=(p.tenant,p.manager)
    where p.tenant=$1 and p.id=$2 and p.id<>p.manager and m.role='manager'`,[actor.tenant,clean(input.person,80)]);
  if(!p)fail(404,'No eligible employee with a line manager.');
  const id=randomUUID(),cycle=clean(input.cycle,80),goal=clean(input.goal,240);
  const out=await rows(db,`insert into talent_review(tenant,id,person,manager,cycle,goal) values($1,$2,$3,$4,$5,$6)
    on conflict(tenant,person,cycle) do nothing returning id`,[actor.tenant,id,p.id,p.manager,cycle,goal]);
  if(!out.length)fail(409,'This employee already has a review for that cycle.');
  await audit(db,actor,id,1,'assign');
  return {id,version:1};
 });
}
export function talentAction(database,actor,id,input){
 return inTenant(database,actor,async(db,v)=>{
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))fail(404,'Review not found.');
  if(!Number.isSafeInteger(input.version)||input.version<1)fail(400,'Expected a review version.');
  const [r]=await rows(db,`select r.* from talent_review r join person p on (p.tenant,p.id)=(r.tenant,r.person)
      where r.tenant=$1 and ${scope} and r.id=$4`,[actor.tenant,v.id,v.role,id]);
  if(!r)fail(404,'Review not found.');
  if(r.version!==input.version)fail(409,'Review changed. Reload before trying again.');
  const action=input.action;
  let change,extra=[];
  if(['progress','submit'].includes(action)&&r.stage==='self'&&r.person===v.id){
   if(!Number.isInteger(input.progress)||input.progress<0||input.progress>100)fail(400,'Enter progress between 0 and 100.');
   change='progress=$4';extra=[input.progress];
   if(action==='submit'){change+=",reflection=$5,stage='manager'";extra.push(clean(input.note,1000));}
  }else if(action==='review'&&r.stage==='manager'&&r.manager===v.id&&v.role==='manager'){
   extra=[clean(input.note,1000),clean(input.development??'',320,false)||null];
   change="feedback=$4,development=$5,stage='complete'";
  }else if(action==='develop'&&r.stage==='complete'&&r.person===v.id&&r.development&&!r.development_done){
   change='development_done=true';
  }else fail(403,'That action is not available for this role and stage.');
  const [updated]=await rows(db,`update talent_review set ${change},version=version+1 where tenant=$1 and id=$2 and version=$3 returning stage,version`,
   [actor.tenant,id,input.version,...extra]);
  if(!updated)fail(409,'Review changed. Reload before trying again.');
  await audit(db,actor,id,updated.version,action);
  return updated;
 });
}
export function talentHistory(database,actor,id){
 return inTenant(database,actor,async(db,v)=>{
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))fail(404,'Review not found.');
  const [r]=await rows(db,`select r.id from talent_review r join person p on (p.tenant,p.id)=(r.tenant,r.person)
    where r.tenant=$1 and ${scope} and r.id=$4`,[actor.tenant,v.id,v.role,id]);
  if(!r)fail(404,'Review not found.');
  return rows(db,`select e.version,e.action,e.at,p.name from talent_event e join person p on (p.tenant,p.id)=(e.tenant,e.actor)
    where e.tenant=$1 and e.review=$2 order by e.version desc limit 50`,[actor.tenant,id]);
 });
}
