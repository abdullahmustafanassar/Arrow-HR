import {Buffer} from 'node:buffer';

export const entitySchema=`
CREATE TABLE IF NOT EXISTS legal_entities(
 tenant TEXT NOT NULL REFERENCES workspaces(id),id TEXT NOT NULL,name TEXT NOT NULL,name_key TEXT NOT NULL,
 code TEXT NOT NULL,code_key TEXT NOT NULL,country TEXT NOT NULL,parent_id TEXT,active_from TEXT NOT NULL,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL,archived_at TEXT,PRIMARY KEY(tenant,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS legal_entities_code ON legal_entities(tenant,code_key);
CREATE INDEX IF NOT EXISTS legal_entities_order ON legal_entities(tenant,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS legal_entities_parent ON legal_entities(tenant,parent_id,archived_at);
CREATE TABLE IF NOT EXISTS employment_positions(
 tenant TEXT NOT NULL REFERENCES workspaces(id),id TEXT NOT NULL,entity_id TEXT NOT NULL,department_id TEXT,
 title TEXT NOT NULL,title_key TEXT NOT NULL,code TEXT NOT NULL,code_key TEXT NOT NULL,active_from TEXT NOT NULL,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL,archived_at TEXT,PRIMARY KEY(tenant,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS employment_position_code ON employment_positions(tenant,entity_id,code_key);
CREATE INDEX IF NOT EXISTS employment_positions_order ON employment_positions(tenant,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS employment_positions_entity ON employment_positions(tenant,entity_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS employment_positions_department ON employment_positions(tenant,department_id,archived_at);
CREATE TABLE IF NOT EXISTS employment_assignments(
 tenant TEXT NOT NULL REFERENCES workspaces(id),id TEXT NOT NULL,employee_id TEXT NOT NULL,position_id TEXT NOT NULL,
 entity_id TEXT NOT NULL,employee_name TEXT NOT NULL,position_title TEXT NOT NULL,entity_name TEXT NOT NULL,
 entity_country TEXT NOT NULL,department_name TEXT NOT NULL,effective_from TEXT NOT NULL,effective_to TEXT,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL,cancelled_at TEXT,PRIMARY KEY(tenant,id)
);
CREATE INDEX IF NOT EXISTS employment_assignment_order ON employment_assignments(tenant,effective_from DESC,id DESC);
CREATE INDEX IF NOT EXISTS employment_assignment_person ON employment_assignments(tenant,employee_id,effective_from,effective_to);
CREATE INDEX IF NOT EXISTS employment_assignment_position ON employment_assignments(tenant,position_id,cancelled_at,effective_to);
CREATE INDEX IF NOT EXISTS employment_assignment_entity ON employment_assignments(tenant,entity_id,effective_from DESC,id DESC);
`;
const countryCodes=new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '));
const normal=v=>v.normalize('NFKC').toLocaleLowerCase('en');
const forever='9999-12-31';

export function makeLegalEntities({all,one,run,access,fail,txt,dt,id,now,sign,equal,find,localDay}){
 const optionalId=v=>v===undefined||v===null||v===''?null:txt(v,64);
 const key=(v)=>{const x=txt(v,32).normalize('NFKC').toUpperCase();if(!/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(x))fail('Use a code with letters, numbers and hyphens.');return x;};
 const foreign=(t,table,x,active=true)=>{
  if(!['legal_entities','employment_positions','employment_assignments'].includes(table))throw Error('Unexpected legal entity table.');
  const r=one('SELECT * FROM '+table+' WHERE tenant=? AND id=?',t,txt(x,64));
  if(!r)fail('Record not found.',404);
  if(active&&r.archived_at)fail('Archived records are read-only.',409);
  return r;
 };
 const notBefore=(v,floor,msg)=>{if(v<floor)fail(msg,409);};
 const status=(r,today)=>r.cancelled_at?'cancelled':r.effective_from>today?'scheduled':r.effective_to&&r.effective_to<today?'ended':'current';
 const activeAssignments=(t,column,value,today)=>{
  if(!['employee_id','position_id','entity_id'].includes(column))throw Error('Unexpected assignment scope.');
  return one(`SELECT id FROM employment_assignments WHERE tenant=? AND ${column}=? AND cancelled_at IS NULL AND (effective_to IS NULL OR effective_to>=?) LIMIT 1`,t,value,today);
 };
 const employeeOpen=(t,x,s)=>!!activeAssignments(t,'employee_id',x,localDay(s.timezone));

 function manageEntity(u,a,d,today){
  const t=u.tenant,r=a==='create-entity'?null:foreign(t,'legal_entities',d.id);
  if(a==='archive-entity'){
   if(one('SELECT id FROM legal_entities WHERE tenant=? AND parent_id=? AND archived_at IS NULL LIMIT 1',t,r.id))fail('Archive or move this entity’s child entities first.',409);
   if(one('SELECT id FROM employment_positions WHERE tenant=? AND entity_id=? AND archived_at IS NULL LIMIT 1',t,r.id))fail('Archive this entity’s active positions first.',409);
   if(activeAssignments(t,'entity_id',r.id,today))fail('End any active or scheduled assignments first.',409);
   run('UPDATE legal_entities SET archived_at=?,updated_at=? WHERE tenant=? AND id=?',now(),now(),t,r.id);
   return r.id;
  }
  const name=txt(d.name??r?.name,120),code=key(d.code??r?.code),country=txt(d.country??r?.country,2).toUpperCase();
  if(!countryCodes.has(country))fail('Choose a recognized two-letter country code.');
  const activeFrom=dt(d.activeFrom??r?.active_from??today),parentId=optionalId(Object.hasOwn(d,'parentId')?d.parentId:r?.parent_id),x=r?.id??id();
  if(parentId){
   const first=foreign(t,'legal_entities',parentId);
   notBefore(activeFrom,first.active_from,'A child cannot be effective before its parent entity.');
   let cur=first;const seen=new Set([x]);
   while(cur){
    if(seen.has(cur.id))fail('That parent would create a legal-entity cycle.',409);
    seen.add(cur.id);cur=cur.parent_id?foreign(t,'legal_entities',cur.parent_id):null;
   }
  }
  if(one('SELECT id FROM legal_entities WHERE tenant=? AND code_key=? AND id!=?',t,normal(code),x))fail('This legal-entity code is already in use.',409);
  if(r){
   const allPositions=one('SELECT id FROM employment_positions WHERE tenant=? AND entity_id=? LIMIT 1',t,x);
   if(allPositions&&country!==r.country)fail('An entity with position history cannot change country.',409);
   if(activeFrom>today&&one('SELECT id FROM legal_entity_access_grants WHERE tenant=? AND entity_id=? AND revoked_at IS NULL',t,x))fail('Revoke current manager grants before moving the legal entity’s start into the future.',409);
   if(activeFrom!==r.active_from&&one('SELECT id FROM employment_assignments WHERE tenant=? AND entity_id=? LIMIT 1',t,x))fail('An entity with assignment history cannot change its effective start.',409);
   if(one('SELECT id FROM legal_entities WHERE tenant=? AND parent_id=? AND archived_at IS NULL AND active_from<? LIMIT 1',t,x,activeFrom))fail('The effective date conflicts with a child entity.',409);
   if(one('SELECT id FROM employment_positions WHERE tenant=? AND entity_id=? AND active_from<? LIMIT 1',t,x,activeFrom))fail('The effective date conflicts with a linked position.',409);
   run('UPDATE legal_entities SET name=?,name_key=?,code=?,code_key=?,country=?,parent_id=?,active_from=?,updated_at=? WHERE tenant=? AND id=?',
    name,normal(name),code,normal(code),country,parentId,activeFrom,now(),t,x);
  }else{
   const at=now();run('INSERT INTO legal_entities(tenant,id,name,name_key,code,code_key,country,parent_id,active_from,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    t,x,name,normal(name),code,normal(code),country,parentId,activeFrom,at,at);
  }
  return x;
 }
 function managePosition(u,a,d,today){
  const t=u.tenant,r=a==='create-position'?null:foreign(t,'employment_positions',d.id);
  if(a==='archive-position'){
   if(activeAssignments(t,'position_id',r.id,today))fail('End or cancel active and scheduled assignments before archiving this position.',409);
   run('UPDATE employment_positions SET archived_at=?,updated_at=? WHERE tenant=? AND id=?',now(),now(),t,r.id);
   return r.id;
  }
  const entity=foreign(t,'legal_entities',d.entityId??r?.entity_id);
  if(r&&entity.id!==r.entity_id)fail('A position cannot move between legal entities.',409);
  const title=txt(d.title??r?.title,120),code=key(d.code??r?.code),departmentId=optionalId(Object.hasOwn(d,'departmentId')?d.departmentId:r?.department_id);
  const activeFrom=dt(d.activeFrom??r?.active_from??(today>entity.active_from?today:entity.active_from)),x=r?.id??id();
  notBefore(activeFrom,entity.active_from,'A position cannot be effective before its legal entity.');
  if(departmentId&&!one('SELECT id FROM org_departments WHERE tenant=? AND id=? AND archived_at IS NULL',t,departmentId))fail('Department not found.',404);
  if(one('SELECT id FROM employment_positions WHERE tenant=? AND entity_id=? AND code_key=? AND id!=?',t,entity.id,normal(code),x))fail('This position code is already in use in the entity.',409);
  if(r){
   if((activeFrom!==r.active_from||departmentId!==r.department_id)&&one('SELECT id FROM employment_assignments WHERE tenant=? AND position_id=? LIMIT 1',t,x))
    fail('A position with assignment history cannot change department or effective start.',409);
   run('UPDATE employment_positions SET department_id=?,title=?,title_key=?,code=?,code_key=?,active_from=?,updated_at=? WHERE tenant=? AND id=?',
    departmentId,title,normal(title),code,normal(code),activeFrom,now(),t,x);
  }else{
   const at=now();run('INSERT INTO employment_positions(tenant,id,entity_id,department_id,title,title_key,code,code_key,active_from,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    t,x,entity.id,departmentId,title,normal(title),code,normal(code),activeFrom,at,at);
  }
  return x;
 }
 function manageAssignment(u,a,d,today){
  const t=u.tenant;
  if(a==='assign-position'){
   const e=find(u,'employees',d.employeeId),p=foreign(t,'employment_positions',d.positionId),entity=foreign(t,'legal_entities',p.entity_id);
   if(e.status!=='active')fail('Choose an active employee.',409);
   const start=dt(d.effectiveFrom),end=d.effectiveTo?dt(d.effectiveTo):null;
   notBefore(start,today,'New assignments must start today or later.');
   notBefore(start,p.active_from,'An assignment cannot start before the position is effective.');
   notBefore(start,entity.active_from,'An assignment cannot start before the legal entity is effective.');
   if(end)notBefore(end,start,'The assignment end must follow its start.');
   if(one('SELECT id FROM employment_assignments WHERE tenant=? AND employee_id=? AND cancelled_at IS NULL AND effective_from<=? AND (effective_to IS NULL OR effective_to>=?) LIMIT 1',t,e.id,end??forever,start))
    fail('This employee already has an overlapping assignment.',409);
   const department=p.department_id?one('SELECT name FROM org_departments WHERE tenant=? AND id=? AND archived_at IS NULL',t,p.department_id):null;
   if(p.department_id&&!department)fail('The position’s department is not active.',409);
   const x=id(),at=now();
   run('INSERT INTO employment_assignments(tenant,id,employee_id,position_id,entity_id,employee_name,position_title,entity_name,entity_country,department_name,effective_from,effective_to,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    t,x,e.id,p.id,entity.id,e.title,p.title,entity.name,entity.country,department?.name||'',start,end,at,at);
   return x;
  }
  const r=foreign(t,'employment_assignments',d.id,false);
  if(r.cancelled_at)fail('This assignment was cancelled.',409);
  if(a==='cancel-assignment'){
   if(r.effective_from<=today)fail('Only a future assignment may be cancelled.',409);
   run('UPDATE employment_assignments SET cancelled_at=?,updated_at=? WHERE tenant=? AND id=?',now(),now(),t,r.id);
   return r.id;
  }
  const end=dt(d.effectiveTo);
  if(r.effective_to&&r.effective_to<today)fail('Ended assignment history is read-only.',409);
  notBefore(end,today,'The effective end date cannot be in the past.');
  notBefore(end,r.effective_from,'The assignment end must follow its start.');
  if(r.effective_to&&end>=r.effective_to)fail('You can only shorten an assignment’s existing end date.',409);
  run('UPDATE employment_assignments SET effective_to=?,updated_at=? WHERE tenant=? AND id=?',end,now(),t,r.id);
  return r.id;
 }
 function act(u,w,a,d){
  access(u,'admin');const today=localDay(JSON.parse(w.settings).timezone);
  if(['create-entity','update-entity','archive-entity'].includes(a))return manageEntity(u,a,d,today);
  if(['create-position','update-position','archive-position'].includes(a))return managePosition(u,a,d,today);
  if(['assign-position','end-assignment','cancel-assignment'].includes(a))return manageAssignment(u,a,d,today);
  fail('Unsupported legal entity action.',404);
 }

 function list(u,w,s,grantedEntityId=null){
  const admin=u.role==='admin',limited=!admin;
  if(limited&&(u.role!=='manager'||!grantedEntityId))fail('An active legal entity grant is required.',403);
  const today=localDay(JSON.parse(w.settings).timezone),view=s.get('view')||'entities',filter=s.get('status')||'all',q=s.get('q')?.trim()||'';
  const selectedEntity=optionalId(s.get('entityId')), selectedEmployee=optionalId(s.get('employeeId')), exact=optionalId(s.get('id'));
  if(limited&&view==='assignments')fail('Employment assignments are restricted to administrators.',403);
  if(limited&&selectedEntity&&selectedEntity!==grantedEntityId)fail('Record not found.',404);
  const size=s.get('limit')??'25',limit=Number(size);
  if(!['entities','positions','assignments'].includes(view)||!/^\d{1,2}$/.test(size)||limit<1||limit>50||q.length>120)
   fail('Invalid legal entity filter or page size.');
  if(!(['all',...(view==='assignments'?['current','scheduled','ended','cancelled']:['active','archived'])].includes(filter)))
   fail('Invalid status filter.');
  if(view!=='assignments'&&selectedEmployee||view==='entities'&&selectedEntity)fail('Invalid relationship filter.');
  const p=[u.tenant],clauses=['a.tenant=?'];
  if(exact){clauses.push('a.id=?');p.push(exact);}
  if(limited){
   clauses.push(view==='entities'?'a.id=? AND a.archived_at IS NULL':'a.entity_id=? AND a.archived_at IS NULL');
   p.push(grantedEntityId);
  }
  const sort=view==='assignments'?'effective_from':'created_at';
  const seal=raw=>sign(JSON.stringify(['legal-entities-v2',u.tenant,u.id,view,filter,q,selectedEntity,selectedEmployee,exact,grantedEntityId,today,raw]));
  const cursor=s.get('cursor');
  if(cursor){
   if(cursor.length>380||!/^[-_a-zA-Z0-9]+\.[a-f0-9]{64}$/.test(cursor))fail('Invalid legal entity cursor.');
   const [raw,digest]=cursor.split('.');if(!equal(digest,seal(raw)))fail('Invalid legal entity cursor.');
   const [date,after]=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));
   clauses.push(`(a.${sort}<? OR (a.${sort}=? AND a.id<?))`);p.push(date,date,after);
  }
  const cfg={
   entities:["legal_entities a LEFT JOIN legal_entities parent ON parent.tenant=a.tenant AND parent.id=a.parent_id","parent.name AS parent_name,EXISTS(SELECT 1 FROM employment_positions z WHERE z.tenant=a.tenant AND z.entity_id=a.id) AS has_positions,EXISTS(SELECT 1 FROM employment_assignments z WHERE z.tenant=a.tenant AND z.entity_id=a.id) AS has_assignments",'name_key','code_key'],
   positions:["employment_positions a JOIN legal_entities e ON e.tenant=a.tenant AND e.id=a.entity_id LEFT JOIN org_departments d ON d.tenant=a.tenant AND d.id=a.department_id","e.name AS entity_name,d.name AS department_name,EXISTS(SELECT 1 FROM employment_assignments z WHERE z.tenant=a.tenant AND z.position_id=a.id) AS has_assignments",'title_key','code_key'],
   assignments:['employment_assignments a',null,'employee_name','position_title']
  }[view];
  if(q){
   const like=normal(q).replaceAll('!','!!').replaceAll('%','!%').replaceAll('_','!_')+'%';
   clauses.push(`(a.id=? OR ${view==='assignments'?'lower(a.'+cfg[2]+')':'a.'+cfg[2]} LIKE ? ESCAPE '!' OR ${view==='assignments'?'lower(a.'+cfg[3]+')':'a.'+cfg[3]} LIKE ? ESCAPE '!')`);
   p.push(q,like,like);
  }
  if(selectedEntity){clauses.push('a.entity_id=?');p.push(selectedEntity);}
  if(selectedEmployee){clauses.push('a.employee_id=?');p.push(selectedEmployee);}
  if(view==='assignments'&&filter!=='all'){
   if(filter==='cancelled')clauses.push('a.cancelled_at IS NOT NULL');
   else{
    clauses.push('a.cancelled_at IS NULL');
    if(filter==='current'){clauses.push('a.effective_from<=? AND (a.effective_to IS NULL OR a.effective_to>=?)');p.push(today,today);}
    if(filter==='scheduled'){clauses.push('a.effective_from>?');p.push(today);}
    if(filter==='ended'){clauses.push('a.effective_to<?');p.push(today);}
   }
  }else if(view!=='assignments'&&filter!=='all')clauses.push('a.archived_at IS '+(filter==='active'?'NULL':'NOT NULL'));
  const rows=all('SELECT a.*'+(cfg[1]?','+cfg[1]:'')+' FROM '+cfg[0]+' WHERE '+clauses.join(' AND ')+` ORDER BY a.${sort} DESC,a.id DESC LIMIT ?`,...p,limit+1);
  if(exact&&!rows.length)fail('Record not found.',404);
  const page=rows.slice(0,limit), last=page.at(-1);
  const raw=rows.length>limit?Buffer.from(JSON.stringify([last[sort],last.id])).toString('base64url'):null;
  const items=page.map(r=>view==='entities'?
   {id:r.id,name:r.name,code:r.code,country:r.country,parentId:admin?r.parent_id:null,parentName:admin?r.parent_name:null,status:r.archived_at?'archived':'active',activeFrom:r.active_from,canChangeCountry:admin&&!r.archived_at&&!r.has_positions,canChangeActiveFrom:admin&&!r.archived_at&&!r.has_assignments}:
   view==='positions'?
   {id:r.id,entityId:r.entity_id,entityName:r.entity_name,departmentId:admin?r.department_id:null,departmentName:admin?r.department_name:null,title:r.title,code:r.code,status:r.archived_at?'archived':'active',activeFrom:r.active_from,canChangeStructure:admin&&!r.archived_at&&!r.has_assignments}:
   {id:r.id,employeeId:r.employee_id,employeeName:r.employee_name,positionId:r.position_id,positionTitle:r.position_title,entityId:r.entity_id,entityName:r.entity_name,country:r.entity_country,departmentName:r.department_name,effectiveFrom:r.effective_from,effectiveTo:r.effective_to,cancelledAt:r.cancelled_at,status:status(r,today)});
  return {items,nextCursor:raw?raw+'.'+seal(raw):null,view,today};
 }
 return {act,list,employeeOpen};
}
