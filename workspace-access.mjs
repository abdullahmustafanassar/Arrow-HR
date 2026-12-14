import {Buffer} from 'node:buffer';

export const workspaceAccessSchema=`
CREATE TABLE IF NOT EXISTS workspace_capabilities (
 tenant TEXT NOT NULL REFERENCES workspaces(id), account_id TEXT NOT NULL REFERENCES users(id),
 capability TEXT NOT NULL CHECK(capability IN ('payroll-review','access-audit')),
 granted_by TEXT NOT NULL, granted_at TEXT NOT NULL, PRIMARY KEY(tenant,account_id,capability)
);
CREATE INDEX IF NOT EXISTS workspace_access_payroll ON records(tenant,created DESC,id DESC) WHERE module='payroll' AND status='locked';
CREATE INDEX IF NOT EXISTS workspace_access_audit ON audit(tenant,at DESC,id DESC) WHERE module IN ('users','workspace-access','legal-entity-access','settings');
`;
const names=['payroll-review','access-audit'];
export function makeWorkspaceAccess({all,one,run,access,fail,txt,now,sign,equal}){
 const listFor=(actor,ids)=>{
  const map=new Map(ids.map(id=>[id,[]]));
  if(!ids.length)return map;
  for(const row of all('SELECT account_id,capability FROM workspace_capabilities WHERE tenant=? AND account_id IN ('+ids.map(()=>'?').join(',')+') ORDER BY capability',actor.tenant,...ids))map.get(row.account_id).push(row.capability);
  return map;
 };
 const list=u=>u.role==='admin'?names:listFor(u,[u.id]).get(u.id);
 const retire=(u,target)=>run('DELETE FROM workspace_capabilities WHERE tenant=? AND account_id=?',u.tenant,target);
 function act(actor,action,data){
  access(actor,'admin');
  const target=txt(data.id,64), cap=data.capability;
  if(!names.includes(cap)||!['grant','revoke'].includes(action))fail('Choose a supported permission change.');
  if(data.confirm!==true)fail('Confirm the permission change.',409);
  const row=one(`SELECT u.id,u.role,d.disabled_at,e.status AS employment
   FROM users u LEFT JOIN account_disables d ON d.tenant=u.tenant AND d.user_id=u.id
   LEFT JOIN records e ON e.tenant=u.tenant AND e.module='employees' AND e.id=u.employee_id
   WHERE u.tenant=? AND u.id=?`,actor.tenant,target);
  if(!row)fail('Account not found.',404);
  if(row.role==='admin'||row.disabled_at||!row.employment||row.employment==='archived')fail('Choose an active non-administrator linked to a current employee record.',409);
  const granted=!!one('SELECT 1 FROM workspace_capabilities WHERE tenant=? AND account_id=? AND capability=?',actor.tenant,target,cap);
  if(granted===(action==='grant'))fail('That permission is already in the requested state.',409);
  if(action==='grant')run('INSERT INTO workspace_capabilities VALUES(?,?,?,?,?)',actor.tenant,target,cap,actor.id,now());
  else run('DELETE FROM workspace_capabilities WHERE tenant=? AND account_id=? AND capability=?',actor.tenant,target,cap);
  run('DELETE FROM sessions WHERE user=?',target);
  return target;
 }
 function report(actor,cap,s){
  if(!list(actor).includes(cap))fail('Not permitted for this role.',403);
  const payroll=cap==='payroll-review', cursor=s.get('cursor');
  const mac=raw=>sign(JSON.stringify(['workspace-review-v1',actor.tenant,actor.id,actor.role,cap,raw]));
  const where=payroll?"tenant=? AND module='payroll' AND status='locked'":"tenant=? AND module IN ('users','workspace-access','legal-entity-access','settings')";
  const time=payroll?'created':'at',params=[actor.tenant];let keyset='';
  if(cursor){
   if(cursor.length>512||!/^[\w-]+\.[a-f0-9]{64}$/.test(cursor))fail('Invalid review page.');
   const [raw,sig]=cursor.split('.');
   if(!equal(sig,mac(raw)))fail('Invalid review page.');
   let key;
   try{key=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));}catch{fail('Invalid review page.');}
   if(!Array.isArray(key)||key.length!==2||key.some(x=>typeof x!=='string'))fail('Invalid review page.');
   keyset=' AND ('+time+',id)<(?,?)';params.push(...key);
  }
  const raw=all('SELECT '+(payroll?'id,title,created,data FROM records':'id,actor,module,action,target,at FROM audit')+' WHERE '+where+keyset+' ORDER BY '+time+' DESC,id DESC LIMIT 26',...params);
  const page=raw.slice(0,25),last=page.at(-1);
  const token=raw.length>25?Buffer.from(JSON.stringify([last[time],last.id])).toString('base64url'):'';
  return {items:payroll?page.map(r=>{const d=JSON.parse(r.data);return {id:r.id,title:r.title,period:d.period,currency:d.currency,base:d.base,allowances:d.allowances,deductions:d.deductions,net:d.net}}):page,
    nextCursor:token?token+'.'+mac(token):null};
 }
 return {list,listFor,retire,act,report};
}
