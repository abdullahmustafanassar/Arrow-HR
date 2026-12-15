import {Buffer} from 'node:buffer';
import {displayAttribution,holdsLeaveForHr} from './entity-attribution.mjs';

export const registerSchema=`
CREATE INDEX IF NOT EXISTS workforce_register_created ON records(tenant,module,created DESC,id DESC) WHERE module IN ('attendance','leave') AND status!='archived';
CREATE INDEX IF NOT EXISTS workforce_register_status ON records(tenant,module,status,created DESC,id DESC) WHERE module IN ('attendance','leave') AND status!='archived';
CREATE INDEX IF NOT EXISTS workforce_register_owner ON records(tenant,module,owner,created DESC,id DESC) WHERE module IN ('attendance','leave') AND status!='archived';
CREATE INDEX IF NOT EXISTS workforce_register_account ON users(tenant,employee_id);
`;
const registers={
 attendance:{states:['complete','checked-in','exception-requested','exception-approved','exception-rejected'],
  fields:['date','checkIn','checkOut','workedMinutes','verification','checkoutVerification','reason','site','siteName','mode','at','timestamp']},
 leave:{states:['pending','approved','rejected','cancelled'],
  fields:['employee','employeeName','start','startDate','end','endDate','type','days']}
};
const matchKeys={attendance:['date','reason','verification','checkoutVerification'],leave:['employee','employeeName','type','start','end']};

export function makeWorkforceRegister({all,fail,sign,equal,dt,map,attendanceReviewForPage}){
 return (u,module,s)=>{
  const spec=registers[module],size=s.get('limit')??'25',limit=Number(size),status=s.get('status')||'all';
  const q=(s.get('q')??'').trim().normalize('NFKC'),from=s.get('from')||'',to=s.get('to')||'';
  if(!/^\d{1,2}$/.test(size)||limit<1||limit>50||q.length>120||/[\u0000-\u001f\u007f]/u.test(q)||(status!=='all'&&!spec.states.includes(status)))fail('Invalid register filters.');
  if(from)dt(from);if(to)dt(to);if(from&&to&&from>to)fail('Select a valid date range.');
  const where=["r.tenant=?","r.module IN ('attendance','leave')","r.module=?","r.status!='archived'"],params=[u.tenant,module];
  const isAdmin=u.role==='admin';
  if(u.role==='manager'){
   // Match the same current reporting relationship used by the approval checks.
   where.push(`r.owner IN (
    SELECT ? UNION SELECT a.id FROM records e JOIN users a ON a.tenant=e.tenant AND a.employee_id=e.id
    WHERE e.tenant=? AND e.module='employees' AND e.status!='archived' AND json_extract(e.data,'$.managerId')=?)`);
   params.push(u.id,u.tenant,u.id);
  }else if(!isAdmin){where.push('r.owner=?');params.push(u.id);}
  if(status!=='all'){where.push('r.status=?');params.push(status);}
  const day=module==='leave'
   ?"coalesce(json_extract(r.data,'$.start'),json_extract(r.data,'$.startDate'),substr(r.created,1,10))"
   :"coalesce(json_extract(r.data,'$.date'),substr(r.created,1,10))";
  if(from){where.push(day+'>=?');params.push(from);}
  if(to){where.push(day+'<=?');params.push(to);}
  if(q){
   const value='%'+q.replaceAll('!','!!').replaceAll('%','!%').replaceAll('_','!_')+'%';
   const columns=['r.title',...matchKeys[module].map(k=>"json_extract(r.data,'$."+k+"')")];
   where.push('('+columns.map(col=>col+" LIKE ? ESCAPE '!'").join(' OR ')+')');params.push(...columns.map(()=>value));
  }
  const signature=raw=>sign(JSON.stringify(['workforce-register-v1',u.tenant,u.id,u.role,module,q,status,from,to,raw]));
  const cursor=s.get('cursor');
  if(cursor){
   const invalid=()=>fail('Invalid register page cursor.');
   if(cursor.length>512||!/^[\w-]+\.[a-f0-9]{64}$/.test(cursor))invalid();
   const [raw,mac]=cursor.split('.');
   if(!equal(mac,signature(raw)))invalid();
   let key;try{key=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));}catch{invalid();}
   if(!Array.isArray(key)||key.length!==2||key.some(x=>typeof x!=='string'))invalid();
   where.push('(r.created,r.id)<(?,?)');params.push(...key);
  }
  const found=all(`SELECT r.*,a.snapshot AS entity_attribution
   FROM records r LEFT JOIN source_entity_attribution a ON a.tenant=r.tenant AND a.module=r.module AND a.source_id=r.id
   WHERE ${where.join(' AND ')} ORDER BY r.created DESC,r.id DESC LIMIT ?`,...params,limit+1);
  const page=found.slice(0,limit),last=page.at(-1);
  const raw=found.length>limit?Buffer.from(JSON.stringify([last.created,last.id])).toString('base64url'):'';
  const attendanceReviewRequired=module==='attendance'?attendanceReviewForPage():null;
  return {items:page.map(r=>{
   const {data,...item}=map(r);
   const visible=Object.fromEntries(spec.fields.filter(k=>Object.hasOwn(data,k)).map(k=>[k,data[k]]));
   return {...item,data:visible,own:r.owner===u.id,...((module==='leave'&&r.status==='pending'&&holdsLeaveForHr(r.entity_attribution))||attendanceReviewRequired?.(r)?{requiresHrReview:true}:{}),...(isAdmin?{entityAttribution:displayAttribution(r.entity_attribution)}:{})};
  }),nextCursor:raw?raw+'.'+signature(raw):null};
 };
}
