import {Fault,inTenant} from './service.mjs';
const get=async(db,sql,params)=>(await db.query(sql,params)).rows[0];
function lookup(db,actor,v,person){
 return get(db,`select p.name,p.title,e.name entity,m.name manager, f.phone,f.department,f.cost_center,coalesce(f.version,0) version
 from person p join entity e on (e.tenant,e.id)=(p.tenant,p.entity)
 left join person m on (m.tenant,m.id)=(p.tenant,p.manager)
 left join work_profile f on (f.tenant,f.person)=(p.tenant,p.id)
 where p.tenant=$1 and p.id=$2 and ($3='hr' or p.id=$4 or ($3='manager' and p.manager=$4))`,
 [actor.tenant,person,v.role,v.id]);
}
function validation(value,max,re){
 if(typeof value!=='string'||value.trim().length>max||!re.test(value.trim()))throw new Fault(400,'Invalid profile field.');
 return value.trim();
}
export function records(database,actor,id,input){
 return inTenant(database,actor,async(db,v)=>{
  if(!/^[a-z0-9-]{1,48}$/.test(id))throw new Fault(404,'Employee not found.');
  const entry=await lookup(db,actor,v,id);
  if(!entry)throw new Fault(404,'Employee not found.');
  const canEdit=v.role==='hr'||v.id===id;
  if(input){
   if(!canEdit)throw new Fault(403,'This profile is read-only.');
   const keys=Object.keys(input).filter(k=>k!=='version');
   if(!keys.length||keys.some(k=>k!=='phone'&&(v.role!=='hr'||!['department','cost_center'].includes(k))))throw new Fault(403,'This field cannot be edited.');
   if(!Number.isSafeInteger(input.version)||input.version!==entry.version)throw new Fault(409,'Profile changed. Reload and try again.');
   const values={phone:entry.phone??'',department:entry.department??'',cost_center:entry.cost_center??''};
   for(const k of keys) values[k]=validation(input[k],k==='phone'?24:64,k==='phone'?/^(?:\+?[0-9][0-9 ()-]{4,23})?$/:/^[\p{L}\p{N} ._&/-]*$/u);
   const changed=keys.filter(k=>values[k]!== (entry[k]??''));
   if(!changed.length)return entry;
   await db.query('insert into work_profile(tenant,person,version) values($1,$2,0) on conflict (tenant,person) do nothing',[actor.tenant,id]);
   const updated=await get(db,`update work_profile set phone=$4,department=$5,cost_center=$6,version=version+1
   where tenant=$1 and person=$2 and version=$3 returning version`,[actor.tenant,id,input.version,...Object.values(values)]);
   if(!updated)throw new Fault(409,'Profile changed. Reload and try again.');
   await db.query('insert into profile_event(tenant,person,version,actor,fields) values($1,$2,$3,$4,$5)',[actor.tenant,id,updated.version,v.id,changed]);
   return {version:updated.version};
  }
  const events=canEdit?(await db.query(`select f.version,f.fields,f.at,p.name from profile_event f
  join person p on (p.tenant,p.id)=(f.tenant,f.actor) where f.tenant=$1 and f.person=$2 order by f.version desc limit 25`,[actor.tenant,id])).rows:[];
  return {...entry,id,canEdit,canHR:v.role==='hr',events};
 });
}
