import {reportableSource,displayAttribution} from './entity-attribution.mjs';
import {Buffer} from 'node:buffer';

export const workflowSchema=`
CREATE TABLE IF NOT EXISTS workflow_policy_revisions(
 tenant TEXT NOT NULL REFERENCES workspaces(id), revision INTEGER NOT NULL,
 settings TEXT NOT NULL, changed_by TEXT NOT NULL, changed_at TEXT NOT NULL,
 PRIMARY KEY(tenant,revision)
);
CREATE TABLE IF NOT EXISTS workflow_tasks(
 tenant TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('onboarding','leave-payroll-review','expense-payroll-review','attendance-payroll-review')),
 state TEXT NOT NULL CHECK(state IN ('open','in-progress','ready','completed')),
 source_module TEXT NOT NULL, source_id TEXT NOT NULL, source_owner TEXT,
 linked_record_id TEXT, assigned_user TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 started_at TEXT, ready_at TEXT, completed_at TEXT,
 PRIMARY KEY(tenant,id), UNIQUE(tenant,kind,source_id)
);
CREATE INDEX IF NOT EXISTS workflow_tasks_order ON workflow_tasks(tenant,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS workflow_tasks_filter ON workflow_tasks(tenant,kind,state,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS workflow_tasks_kind ON workflow_tasks(tenant,kind,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS workflow_tasks_state ON workflow_tasks(tenant,state,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS workflow_tasks_owner ON workflow_tasks(tenant,assigned_user,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS workflow_assignee_name ON users(tenant,name COLLATE NOCASE,id) WHERE role IN ('admin','manager');
`;
const flagNames=Object.freeze(['hireOnboarding','leavePayrollReview','expensePayrollReview','attendancePayrollReview']);
const initial=Object.freeze(Object.fromEntries(flagNames.map(k=>[k,false])));
const states=['all','open','in-progress','ready','completed'];
const kinds=['all','onboarding','leave-payroll-review','expense-payroll-review','attendance-payroll-review'];
const triggers={
 'recruiting:hire':['hireOnboarding','onboarding','hired'],
 'leave:approve':['leavePayrollReview','leave-payroll-review','approved'],
 'expenses:approve-expense':['expensePayrollReview','expense-payroll-review','approved'],
 'attendance:resolve-exception':['attendancePayrollReview','attendance-payroll-review','exception-approved']
};
export function makeEnterpriseWorkflows({all,one,run,fail,access,txt,now,id,sign,equal,add,find,teamUser}){
 const policy=t=>one('SELECT revision,settings,changed_at FROM workflow_policy_revisions WHERE tenant=? ORDER BY revision DESC LIMIT 1',t);
 const getSettings=row=>row?JSON.parse(row.settings):{...initial};
 const tokenFor=(u,r,v)=>sign(JSON.stringify(['workflows-policy-v1',u.tenant,u.id,r?.revision??0,flagNames.map(k=>v[k])]));
 function preview(u,d){
  access(u,'admin');
  if(flagNames.some(k=>typeof d[k]!=='boolean'))fail('Set each workflow option explicitly.');
  const r=policy(u.tenant),next=Object.fromEntries(flagNames.map(k=>[k,d[k]]));
  return {settings:next,previous:getSettings(r),token:tokenFor(u,r,next)};
 }
 function setPolicy(u,d){
  const {settings,previous,token}=preview(u,d), r=policy(u.tenant);
  if(d.confirm!==true||typeof d.token!=='string'||d.token.length!==token.length||!equal(d.token,token))fail('Review the latest workflow settings before confirming.',409);
  if(flagNames.every(k=>previous[k]===settings[k]))fail('No workflow settings changed.',409);
  const v=(r?.revision??0)+1;
  run('INSERT INTO workflow_policy_revisions(tenant,revision,settings,changed_by,changed_at) VALUES(?,?,?,?,?)',u.tenant,v,JSON.stringify(settings),u.id,now());
  return String(v);
 }
 const scoped=(u,r)=>u.role==='admin'||(u.role==='manager'&&r.assigned_user===u.id&&r.kind!=='onboarding'&&!!r.source_owner&&teamUser(u,r.source_owner));
 function assignee(t,x){
  return one("SELECT u.id,u.name,u.role FROM users u WHERE tenant=? AND id=? AND role IN ('admin','manager') AND NOT EXISTS(SELECT 1 FROM account_disables d WHERE d.tenant=u.tenant AND d.user_id=u.id)",t,x);
 }
 function act(u,a,d){
  if(a==='apply-settings')return setPolicy(u,d);
  access(u,'admin','manager');
  const r=one('SELECT * FROM workflow_tasks WHERE tenant=? AND id=?',u.tenant,txt(d.id,64));
  if(!r||!scoped(u,r))fail('Workflow task not found.',404);
  if(a==='assign'){
   access(u,'admin');
   if(r.state==='completed')fail('Completed tasks cannot be reassigned.',409);
   if(!Object.hasOwn(d,'userId')||typeof d.userId!=='string')fail('Choose an owner or explicitly clear the assignment.');
   const to=d.userId?assignee(u.tenant,txt(d.userId,64)):null;
   if(d.userId&&!to)fail('Choose an active administrator or manager in this workspace.',404);
   if(to?.id&&to.id===r.source_owner)fail('The employee cannot be assigned their own payroll review.',409);
   if(to?.role==='manager'&&(r.kind==='onboarding'||!r.source_owner||!teamUser({...to,tenant:u.tenant},r.source_owner)))
    fail('Choose a manager responsible for the employee in this review.',409);
   if(r.assigned_user===(to?.id??null))fail('This task already has that owner.',409);
   run('UPDATE workflow_tasks SET assigned_user=?,updated_at=? WHERE tenant=? AND id=?',to?.id??null,now(),u.tenant,r.id);
   return r.id;
  }
  const transitions={start:['open','in-progress','started_at'],'mark-ready':['in-progress','ready','ready_at'],complete:['ready','completed','completed_at']};
  if(a==='complete'){access(u,'admin');if(u.id===r.source_owner)fail('A separate administrator must complete this payroll review.',409);}
  if(!Object.hasOwn(transitions,a))fail('Unsupported workflow action.',404);
  const [from,to,column]=transitions[a];
  if(r.state!==from)fail('The workflow task cannot move from its current status.',409);
  const timestamp=now();
  run(`UPDATE workflow_tasks SET state=?,updated_at=?,${column}=? WHERE tenant=? AND id=?`,to,timestamp,timestamp,u.tenant,r.id);
  return r.id;
 }
 function list(u,search){
  access(u,'admin','manager');
  const state=search.get('state')||'all',kind=search.get('kind')||'all';
  const rawLimit=search.get('limit')??'25',limit=Number(rawLimit);
  if(!states.includes(state)||!kinds.includes(kind)||!/^\d{1,2}$/.test(rawLimit)||limit<1||limit>50)fail('Invalid workflow filter or page size.');
  const isAdmin=u.role==='admin';
  const where=['t.tenant=?'],p=[u.tenant];
  if(!isAdmin){
   where.push("t.assigned_user=? AND t.kind!='onboarding' AND EXISTS (SELECT 1 FROM users s JOIN records e ON e.tenant=s.tenant AND e.module='employees' AND e.id=s.employee_id AND e.status!='archived' WHERE s.tenant=t.tenant AND s.id=t.source_owner AND json_extract(e.data,'$.managerId')=?)");
   p.push(u.id,u.id);
  }
  if(state!=='all'){where.push('t.state=?');p.push(state);}
  if(kind!=='all'){where.push('t.kind=?');p.push(kind);}
  const seal=(raw)=>sign(JSON.stringify(['workflow-cursor-v1',u.tenant,u.id,state,kind,raw]));
  const cursor=search.get('cursor');
  if(cursor){
   if(cursor.length>240||!/^[-_a-zA-Z0-9]+\.[a-f0-9]{64}$/.test(cursor))fail('Invalid workflow page cursor.');
   const [raw,digest]=cursor.split('.');
   if(!equal(digest,seal(raw)))fail('Invalid workflow page cursor.');
   let after;try{after=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));}catch{fail('Invalid workflow page cursor.');}
   if(!Array.isArray(after)||after.length!==2||typeof after[0]!=='string'||typeof after[1]!=='string')fail('Invalid workflow page cursor.');
   where.push('(t.created_at<? OR (t.created_at=? AND t.id<?))');
   p.push(after[0],after[0],after[1]);
  }
  const attribution=isAdmin?' LEFT JOIN source_entity_attribution s ON s.tenant=t.tenant AND s.module=t.source_module AND s.source_id=t.source_id':'';
  const result=all('SELECT t.*,a.name AS assigned_name'+(isAdmin?',s.snapshot AS entity_attribution':'')+' FROM workflow_tasks t LEFT JOIN users a ON a.tenant=t.tenant AND a.id=t.assigned_user'+attribution+' WHERE '+where.join(' AND ')+' ORDER BY t.created_at DESC,t.id DESC LIMIT ?',...p,limit+1);
  const page=result.slice(0,limit), last=page.at(-1);
  const rawNext=result.length>limit?Buffer.from(JSON.stringify([last.created_at,last.id])).toString('base64url'):null;
  return {items:page.map(r=>({
   id:r.id,kind:r.kind,state:r.state,createdAt:r.created_at,updatedAt:r.updated_at,
   startedAt:r.started_at,readyAt:r.ready_at,completedAt:r.completed_at,canAct:true,canComplete:isAdmin&&r.source_owner!==u.id,
   assignedUserId:r.assigned_user,assignedName:r.assigned_name,
   ...(isAdmin?{sourceId:r.source_id,sourceModule:r.source_module,linkedRecordId:r.linked_record_id}:{}),
   ...(isAdmin&&reportableSource(r.source_module)?{entityAttribution:displayAttribution(r.entity_attribution)}:{})
  })),nextCursor:rawNext?rawNext+'.'+seal(rawNext):null,canAdmin:isAdmin,
   settings:isAdmin?getSettings(policy(u.tenant)):null
  };
 }
 function listAssignees(u,s){
  access(u,'admin');
  const task=one('SELECT * FROM workflow_tasks WHERE tenant=? AND id=?',u.tenant,txt(s.get('taskId'),64));
  if(!task)fail('Workflow task not found.',404);
  const q=s.get('q')?.trim()||'',size=s.get('limit')??'25',limit=Number(size);
  if(!/^\d{1,2}$/.test(size)||limit<1||limit>50||q.length>120)fail('Invalid assignee search.');
  const where=["a.tenant=?","a.role IN ('admin','manager')","NOT EXISTS(SELECT 1 FROM account_disables d WHERE d.tenant=a.tenant AND d.user_id=a.id)"],p=[u.tenant];
  if(task.source_owner){where.push('a.id!=?');p.push(task.source_owner);}
  const manager=task.source_owner&&one("SELECT json_extract(e.data,'$.managerId') AS id FROM users s JOIN records e ON e.tenant=s.tenant AND e.module='employees' AND e.id=s.employee_id AND e.status!='archived' WHERE s.tenant=? AND s.id=?",u.tenant,task.source_owner)?.id;
  where.push("(a.role='admin' OR a.id=?)");p.push(manager||'');
  if(q){where.push("(a.id=? OR a.name LIKE ? ESCAPE '!')");p.push(q,q.replaceAll('!','!!').replaceAll('%','!%').replaceAll('_','!_')+'%');}
  const seal=raw=>sign(JSON.stringify(['workflow-assignees-v1',u.tenant,u.id,task.id,q,raw]));
  const cursor=s.get('cursor');
  if(cursor){
   if(cursor.length>1400||!/^[-_a-zA-Z0-9]+\.[a-f0-9]{64}$/.test(cursor))fail('Invalid assignee cursor.');
   const [raw,digest]=cursor.split('.');if(!equal(digest,seal(raw)))fail('Invalid assignee cursor.');
   const [name,after]=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));
   where.push('(a.name COLLATE NOCASE>? OR (a.name COLLATE NOCASE=? AND a.id>?))');p.push(name,name,after);
  }
  const rows=all('SELECT a.id,a.name,a.role FROM users a WHERE '+where.join(' AND ')+' ORDER BY a.name COLLATE NOCASE,a.id LIMIT ?',...p,limit+1);
  const items=rows.slice(0,limit),last=items.at(-1),raw=rows.length>limit?Buffer.from(JSON.stringify([last.name,last.id])).toString('base64url'):null;
  return {items,nextCursor:raw?raw+'.'+seal(raw):null};
 }
 // Must run within the same transaction as the verified manual source transition.
 // Never reprocess historical records merely because the workspace enabled a trigger.
 function handoff(u,module,action,sourceId){
  const key=module+':'+action;
  if(!Object.hasOwn(triggers,key))return null;
  const [flag,kind,expected]=triggers[key];
  if(!getSettings(policy(u.tenant))[flag])return null;
  const source=find(u,module,sourceId);
  if(source.status!==expected)fail('The source handoff did not finish.',409);
  const known=one('SELECT id FROM workflow_tasks WHERE tenant=? AND kind=? AND source_id=?',u.tenant,kind,sourceId);
  if(known)return known.id;
  const x=id(),at=now();
  const linked=kind==='onboarding'?add(u.tenant,'lifecycle',null,'New hire onboarding handoff','planned',{
   stage:'Onboarding',checklist:['Confirm hire documentation and start date','Plan equipment and access','Schedule first-week check-ins'],workflowTaskId:x
  }):null;
  run("INSERT INTO workflow_tasks(tenant,id,kind,state,source_module,source_id,source_owner,linked_record_id,assigned_user,created_at,updated_at) VALUES(?,?,?,'open',?,?,?,?,?,?,?)",
   u.tenant,x,kind,module,sourceId,kind==='onboarding'?null:source.owner,linked,null,at,at);
  run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',u.tenant,id(),u.id,'workflow','create:'+kind,x,at);
  return x;
 }
 return {preview,act,list,listAssignees,handoff};
}
