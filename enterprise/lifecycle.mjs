import {randomUUID} from 'node:crypto';
import {inTenant,Fault} from './service.mjs';
const templates=Object.freeze({
 onboard:[['review-policy','person'],['welcome-meeting','manager'],['confirm-documents','hr']],
 offboard:[['return-equipment','person'],['handover','manager'],['review-closure','hr']]
});
const all=async(c,sql,args)=>(await c.query(sql,args)).rows;
const one=async(...a)=>(await all(...a))[0];
const fail=(status,message)=>{throw new Fault(status,message);};
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
export function createJourney(db,actor,{person,kind}){
 return inTenant(db,actor,async(c,me)=>{
  if(me.role!=='hr')fail(403,'Only group HR can assign a journey.');
  if(!Object.hasOwn(templates,kind)||typeof person!=='string'||person.length>80)fail(400,'Choose a valid employee and journey.');
  const employee=await one(c,`select p.manager from person p join membership e on (e.tenant,e.person)=(p.tenant,p.id)
    join membership m on (m.tenant,m.person)=(p.tenant,p.manager)
    where p.tenant=$1 and p.id=$2 and e.role='employee' and m.role='manager'`,[actor.tenant,person]);
  if(!employee)fail(404,'Eligible employee and line manager required.');
  const id=randomUUID();
  const inserted=await one(c,`insert into lifecycle(tenant,id,person,kind,created_by) values($1,$2,$3,$4,$5)
    on conflict(tenant,person,kind) do nothing returning id`,[actor.tenant,id,person,kind,me.id]);
  if(!inserted)fail(409,'This person already has this journey.');
  for(const [step,owner] of templates[kind]){
   await c.query('insert into lifecycle_task(tenant,journey,step,owner) values($1,$2,$3,$4)',[actor.tenant,id,step,{person,manager:employee.manager,hr:me.id}[owner]]);
  }
  await c.query("insert into lifecycle_event(tenant,journey,step,actor) values($1,$2,'assigned',$3)",[actor.tenant,id,me.id]);
  return inserted;
 });
}
export function journeys(db,actor){
 return inTenant(db,actor,async(c,me)=>{
  const where=`from lifecycle j join person p on (p.tenant,p.id)=(j.tenant,j.person)
    where j.tenant=$1 and ($3='hr' or j.person=$2 or exists(select 1 from lifecycle_task m
      where (m.tenant,m.journey)=(j.tenant,j.id) and m.owner=$2))`;
  const a=[actor.tenant,me.id,me.role];
  const records=await all(c,`select j.id,j.kind,p.name ${where} order by j.created desc,j.id limit 30`,a);
  const ids=records.map(x=>x.id);
  const tasks=await all(c,`select t.journey,t.step,t.completed,t.owner=$2 can_complete,o.name owner
    from lifecycle_task t join person o on (o.tenant,o.id)=(t.tenant,t.owner)
    where t.tenant=$1 and t.journey=any($3::uuid[]) order by t.step`,[actor.tenant,me.id,ids]);
  const events=await all(c,`select e.journey,e.step,e.at,p.name actor from lifecycle_event e
    join person p on (p.tenant,p.id)=(e.tenant,e.actor)
    where e.tenant=$1 and e.journey=any($2::uuid[]) order by e.at,e.step`,[actor.tenant,ids]);
  const eligible=me.role==='hr'?await all(c,`select p.id,p.name from person p
    join membership e on (e.tenant,e.person)=(p.tenant,p.id)
    join membership m on (m.tenant,m.person)=(p.tenant,p.manager)
    where p.tenant=$1 and e.role='employee' and m.role='manager' order by p.name,p.id limit 100`,[actor.tenant]):[];
  return {canAssign:me.role==='hr',eligible,records:records.map(r=>({...r,tasks:tasks.filter(t=>t.journey===r.id),events:events.filter(e=>e.journey===r.id)}))};
 });
}
export function completeTask(db,actor,id,step){
 return inTenant(db,actor,async(c,me)=>{
  if(!uuid(id)||typeof step!=='string'||step.length>40)fail(400,'Invalid task.');
  const done=await one(c,`update lifecycle_task set actor=$4,completed=now()
    where tenant=$1 and journey=$2 and step=$3 and owner=$4 and completed is null returning completed`,[actor.tenant,id,step,me.id]);
  if(!done){
   const own=await one(c,'select completed from lifecycle_task where tenant=$1 and journey=$2 and step=$3 and owner=$4',[actor.tenant,id,step,me.id]);
   fail(own?409:404,own?'Task already completed.':'Task not found.');
  }
  await c.query('insert into lifecycle_event(tenant,journey,step,actor) values($1,$2,$3,$4)',[actor.tenant,id,step,me.id]);
  return done;
 });
}
