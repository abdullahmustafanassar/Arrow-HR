import {Buffer} from 'node:buffer';

export const entityAccessSchema=`
CREATE TABLE IF NOT EXISTS legal_entity_access_grants(
 tenant TEXT NOT NULL REFERENCES workspaces(id),id TEXT NOT NULL,entity_id TEXT NOT NULL,manager_id TEXT NOT NULL,
 entity_name TEXT NOT NULL,manager_name TEXT NOT NULL,granted_at TEXT NOT NULL,granted_by TEXT NOT NULL,
 revoked_at TEXT,revoked_by TEXT,revoke_reason TEXT,PRIMARY KEY(tenant,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS legal_entity_one_active_grant ON legal_entity_access_grants(tenant,manager_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS legal_entity_grants_order ON legal_entity_access_grants(tenant,granted_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS legal_entity_grants_by_entity ON legal_entity_access_grants(tenant,entity_id,granted_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS legal_entity_grants_by_manager ON legal_entity_access_grants(tenant,manager_id,granted_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS legal_entity_access_epochs(
 tenant TEXT NOT NULL REFERENCES workspaces(id),principal TEXT NOT NULL,epoch INTEGER NOT NULL,
 PRIMARY KEY(tenant,principal)
);
CREATE INDEX IF NOT EXISTS legal_entity_eligible_manager_order ON users(tenant,name COLLATE NOCASE,id) WHERE role='manager';
`;

export function makeLegalEntityAccess({all,one,run,access,fail,txt,id,now,sign,equal,localDay}){
 const epoch=(t,p)=>one('SELECT epoch FROM legal_entity_access_epochs WHERE tenant=? AND principal=?',t,p)?.epoch??0;
 const bump=(t,p)=>run('INSERT INTO legal_entity_access_epochs(tenant,principal,epoch) VALUES(?,?,1) ON CONFLICT(tenant,principal) DO UPDATE SET epoch=epoch+1',t,p);
 const activeManager=(t,m)=>one("SELECT u.id,u.name FROM users u WHERE u.tenant=? AND u.id=? AND u.role='manager' AND NOT EXISTS(SELECT 1 FROM account_disables b WHERE b.tenant=u.tenant AND b.user_id=u.id)",t,m);
 const today=w=>localDay(JSON.parse(w.settings).timezone);
 const activeEntity=(t,x,w)=>one('SELECT id,name FROM legal_entities WHERE tenant=? AND id=? AND archived_at IS NULL AND active_from<=?',t,x,today(w));
 function assigned(u,w){
  if(u.role!=='manager')return null;
  return one("SELECT g.entity_id FROM legal_entity_access_grants g JOIN legal_entities e ON e.tenant=g.tenant AND e.id=g.entity_id WHERE g.tenant=? AND g.manager_id=? AND g.revoked_at IS NULL AND e.archived_at IS NULL AND e.active_from<=?",u.tenant,u.id,today(w))?.entity_id??null;
 }
 function capabilities(u,w){
  const admin=u.role==='admin',entityId=assigned(u,w);
  return {epoch:epoch(u.tenant,admin?'workspace':u.id),canManage:admin,canViewEntities:admin||!!entityId,canViewPositions:admin||!!entityId,canViewAssignments:admin,entityId};
 }
 function revoke(u,r,reason){
  const t=u.tenant;
  run('UPDATE legal_entity_access_grants SET revoked_at=?,revoked_by=?,revoke_reason=? WHERE tenant=? AND id=? AND revoked_at IS NULL',now(),u.id,reason,t,r.id);
  bump(t,r.manager_id);bump(t,'workspace');
  if(reason!=='manual')run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',t,id(),u.id,'legal-entity-access','revoke:'+reason,r.id,now());
 }
 function retireForAccount(u,managerId){
  for(const r of all('SELECT id,manager_id FROM legal_entity_access_grants WHERE tenant=? AND manager_id=? AND revoked_at IS NULL',u.tenant,managerId))
   revoke(u,r,'account-access-change');
 }
 function retireForEntity(u,entityId){
  for(const r of all('SELECT id,manager_id FROM legal_entity_access_grants WHERE tenant=? AND entity_id=? AND revoked_at IS NULL',u.tenant,entityId))
   revoke(u,r,'entity-archive');
 }
 function act(u,w,a,d){
  access(u,'admin');
  if(d.confirm!==true)fail('Confirm this access change explicitly.',409);
  const t=u.tenant;
  if(a==='grant'){
   const m=activeManager(t,txt(d.managerId,64)),e=activeEntity(t,txt(d.entityId,64),w);
   if(!m||!e)fail('Active manager or legal entity not found.',404);
   if(one('SELECT id FROM legal_entity_access_grants WHERE tenant=? AND manager_id=? AND revoked_at IS NULL',t,m.id))
    fail('Revoke this manager’s existing entity access before granting new access.',409);
   const x=id();
   run('INSERT INTO legal_entity_access_grants(tenant,id,entity_id,manager_id,entity_name,manager_name,granted_at,granted_by) VALUES(?,?,?,?,?,?,?,?)',
    t,x,e.id,m.id,e.name,m.name,now(),u.id);
   bump(t,m.id);bump(t,'workspace');return x;
  }
  if(a==='revoke'){
   const r=one('SELECT id,manager_id,revoked_at FROM legal_entity_access_grants WHERE tenant=? AND id=?',t,txt(d.id,64));
   if(!r)fail('Entity grant not found.',404);
   if(r.revoked_at)fail('Entity access is already revoked.',409);
   revoke(u,r,'manual');return r.id;
  }
  fail('Unsupported entity access action.',404);
 }
 function list(u,w,s){
  const view=s.get('view')||'grants';
  if(!['grants','managers'].includes(view))fail('Unsupported entity access view.');
  const cap=capabilities(u,w);
  if(!cap.canManage){
   if(view==='managers')access(u,'admin');
   return {...cap,items:[],nextCursor:null};
  }
  const t=u.tenant,status=s.get('status')||'all',entityId=s.get('entityId')||'',managerId=s.get('managerId')||'',q=s.get('q')?.trim()||'';
  const size=s.get('limit')??'25',limit=Number(size);
  if(!/^\d{1,2}$/.test(size)||limit<1||limit>50||q.length>120||entityId.length>64||managerId.length>64||!['all','active','revoked'].includes(status))
   fail('Invalid entity access filter or page size.');
  if(view==='managers'&&(entityId||managerId||status!=='all'))fail('Invalid manager search filter.');
  const params=[t],where=['a.tenant=?'];
  const seal=raw=>sign(JSON.stringify(['entity-access-cursor-v1',t,u.id,view,status,entityId,managerId,q,raw]));
  const cursor=s.get('cursor');
  if(cursor){
   if(cursor.length>1400||!/^[-_a-zA-Z0-9]+\.[a-f0-9]{64}$/.test(cursor))fail('Invalid entity access cursor.');
   const [raw,digest]=cursor.split('.');
   if(!equal(digest,seal(raw)))fail('Invalid entity access cursor.');
   const [sort,after]=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));
   where.push(view==='managers'?'(a.name COLLATE NOCASE>? OR (a.name COLLATE NOCASE=? AND a.id>?))':'(a.granted_at<? OR (a.granted_at=? AND a.id<?))');
   params.push(sort,sort,after);
  }
  let results;
  if(view==='managers'){
   where.push("a.role='manager' AND NOT EXISTS(SELECT 1 FROM account_disables d WHERE d.tenant=a.tenant AND d.user_id=a.id) AND NOT EXISTS(SELECT 1 FROM legal_entity_access_grants g WHERE g.tenant=a.tenant AND g.manager_id=a.id AND g.revoked_at IS NULL)");
   if(q){where.push("(a.id=? OR a.name LIKE ? ESCAPE '!')");params.push(q,q.replaceAll('!','!!').replaceAll('%','!%').replaceAll('_','!_')+'%');}
   results=all('SELECT a.id,a.name FROM users a WHERE '+where.join(' AND ')+' ORDER BY a.name COLLATE NOCASE,a.id LIMIT ?',...params,limit+1);
  }else{
   if(entityId){where.push('a.entity_id=?');params.push(entityId);}
   if(managerId){where.push('a.manager_id=?');params.push(managerId);}
   if(status!=='all')where.push('a.revoked_at IS '+(status==='active'?'NULL':'NOT NULL'));
   results=all('SELECT a.*,u.name AS current_manager_name,e.name AS current_entity_name FROM legal_entity_access_grants a LEFT JOIN users u ON u.tenant=a.tenant AND u.id=a.manager_id LEFT JOIN legal_entities e ON e.tenant=a.tenant AND e.id=a.entity_id WHERE '+where.join(' AND ')+' ORDER BY a.granted_at DESC,a.id DESC LIMIT ?',...params,limit+1);
  }
  const page=results.slice(0,limit),last=page.at(-1),raw=results.length>limit?Buffer.from(JSON.stringify([last[view==='managers'?'name':'granted_at'],last.id])).toString('base64url'):null;
  return {...cap,items:view==='managers'?page:page.map(r=>({id:r.id,entityId:r.entity_id,entityName:r.current_entity_name||r.entity_name,managerId:r.manager_id,managerName:r.current_manager_name||r.manager_name,status:r.revoked_at?'revoked':'active',grantedAt:r.granted_at,revokedAt:r.revoked_at})),nextCursor:raw?raw+'.'+seal(raw):null};
 }
 return {act,list,assigned,capabilities,retireForAccount,retireForEntity};
}
