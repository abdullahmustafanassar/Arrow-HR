export function buildOrganisation({all,one,run,id,now,find,change,txt,fail,access}){
 const key=v=>v.normalize('NFKC').toLocaleLowerCase('en');
 const opt=(v,max)=>v===undefined||v===null||v===''?'':txt(v,max);
 const meta=r=>JSON.parse(r.data);
 const employees=t=>all("SELECT id,title,status,data FROM records WHERE tenant=? AND module='employees' AND status!='archived' ORDER BY title COLLATE NOCASE,id",t);
 const departments=t=>all("SELECT * FROM org_departments WHERE tenant=? AND archived_at IS NULL ORDER BY name_key,id",t);
 const linked=t=>all("SELECT u.id,u.employee_id,u.role,(d.user_id IS NULL) AS enabled FROM users u LEFT JOIN account_disables d ON d.tenant=u.tenant AND d.user_id=u.id WHERE u.tenant=? AND u.employee_id IS NOT NULL",t);
 const index=rs=>new Map(rs.map(r=>[r.id,r]));
 const tableById=(t,x)=>one('SELECT * FROM org_departments WHERE tenant=? AND id=? AND archived_at IS NULL',t,txt(x,64));
 const department=(t,x)=>tableById(t,x)||fail('Department not found.',404);
 function assertNoCycle(current,parent,next){
  const visited=new Set(current?[current]:[]);
  for(let x=parent;x;x=next(x)){
   if(visited.has(x))fail('That assignment would create a reporting cycle.',409);
   visited.add(x);
  }
 }
 function manager(u,employeeId,value){
  if(value===undefined||value===null||value==='')return '';
  const candidate=one("SELECT u.id,u.employee_id FROM users u JOIN records e ON e.tenant=u.tenant AND e.module='employees' AND e.id=u.employee_id AND e.status!='archived' WHERE u.tenant=? AND u.id=? AND u.role IN ('admin','manager') AND NOT EXISTS (SELECT 1 FROM account_disables d WHERE d.tenant=u.tenant AND d.user_id=u.id)",u.tenant,txt(value,64));
  if(!candidate)fail('Choose an active manager with an employee record in this workspace.');
  const people=index(employees(u.tenant)), accounts=index(linked(u.tenant));
  assertNoCycle(employeeId,candidate.employee_id,x=>accounts.get(people.has(x)?meta(people.get(x)).managerId:null)?.employee_id);
  return candidate.id;
 }
 function read(u){
  const isAdmin=u.role==='admin', managerScope=u.role==='manager'?u.id:'', self=u.employee_id||'';
  const scoped="tenant=? AND module='employees' AND status!='archived' AND (id=? OR (?!='' AND json_extract(data,'$.managerId')=?))";
  const args=[u.tenant,self,managerScope,managerScope];
  const visible=isAdmin?employees(u.tenant):all("SELECT id,title,status,data FROM records WHERE "+scoped+' ORDER BY title COLLATE NOCASE,id',...args);
  const eligible=isAdmin?linked(u.tenant):all("SELECT id,employee_id FROM users WHERE tenant=? AND id IN (SELECT json_extract(data,'$.managerId') FROM records WHERE "+scoped+")",u.tenant,...args);
  const accounts=index(eligible), visibleById=index(visible), data=visible.map(r=>[r,meta(r)]),names=new Map(),counts=new Map();
  const deps=isAdmin?departments(u.tenant):all(`WITH RECURSIVE visible_depts(id) AS (
    SELECT json_extract(data,'$.departmentId') FROM records WHERE ${scoped}
    UNION
    SELECT d.parent_id FROM org_departments d JOIN visible_depts v ON d.id=v.id WHERE d.tenant=? AND d.archived_at IS NULL AND d.parent_id IS NOT NULL
  ) SELECT * FROM org_departments WHERE tenant=? AND archived_at IS NULL AND id IN (SELECT id FROM visible_depts) ORDER BY name_key,id`,...args,u.tenant,u.tenant);
  const byId=index(deps);
  // Restricted users receive ancestors of their own employee/report departments, never unrelated departments.
  const depIds=new Set();
  for(const [,profile] of data){
   if(byId.has(profile.departmentId))counts.set(profile.departmentId,(counts.get(profile.departmentId)||0)+1);
   else if(typeof profile.department==='string'&&profile.department.trim()){
    const name=profile.department.trim(),canon=key(name);
    const old=names.get(canon)||{name,employeeCount:0};old.employeeCount++;names.set(canon,old);
   }
   for(let x=profile.departmentId;x&&byId.has(x)&&!depIds.has(x);x=byId.get(x).parent_id)depIds.add(x);
  }
  const managers=isAdmin?eligible.filter(a=>a.enabled&&['admin','manager'].includes(a.role)&&visibleById.has(a.employee_id)):[];
  const managerEmployeeIds=new Set(managers.map(a=>a.employee_id));
  return {
   departments:deps.filter(d=>isAdmin||depIds.has(d.id)).map(d=>({id:d.id,name:d.name,code:d.code,parentId:d.parent_id||'',leadEmployeeId:visibleById.has(d.lead_employee_id)?d.lead_employee_id:'',employeeCount:counts.get(d.id)||0})),
   employees:data.map(([r,p])=>{
    const m=accounts.get(p.managerId);
    return {id:r.id,name:r.title,position:String(p.position||''),departmentId:byId.has(p.departmentId)?p.departmentId:'',department:byId.get(p.departmentId)?.name||String(p.department||''),managerEmployeeId:visibleById.has(m?.employee_id)?m.employee_id:'',managerUserId:isAdmin?(m?.id||''):'',outsideScopeManager:Boolean(!isAdmin&&m?.employee_id&&!visibleById.has(m.employee_id)),canManage:managerEmployeeIds.has(r.id)};
   }),
   managers:managers.map(a=>({id:a.id,employeeId:a.employee_id,name:visibleById.get(a.employee_id).title})),
   legacyDepartments:[...names.values()].sort((a,b)=>a.name.localeCompare(b.name)),canEdit:isAdmin,
   completeness:{employees:visible.length,departments:isAdmin?deps.length:depIds.size}
  };
 }
 function act(u,a,d){
  access(u,'admin');
  const t=u.tenant;
  if(a==='create-department'||a==='update-department'||a==='adopt-department'){
   const r=a==='update-department'?department(t,d.id):null;
   const name=txt(d.name??r?.name,100),nameKey=key(name);
   const code=opt(d.code===undefined?r?.code:d.code,32),codeKey=key(code);
   const parentId=opt(d.parentId===undefined?r?.parent_id:d.parentId,64);
   const lead=opt(d.leadEmployeeId===undefined?r?.lead_employee_id:d.leadEmployeeId,64);
   if(parentId)department(t,parentId);
   if(lead)find(u,'employees',lead);
   const allDeps=index(departments(t)),x=r?.id||id();
   assertNoCycle(x,parentId,k=>allDeps.get(k)?.parent_id);
   if([...allDeps.values()].some(dep=>dep.id!==x&&(dep.name_key===nameKey||codeKey&&dep.code_key===codeKey)))fail('A department already uses this name or code.',409);
   if(a==='adopt-department'&&!employees(t).some(e=>{const p=meta(e);return !p.departmentId&&typeof p.department==='string'&&key(p.department.trim())===nameKey;}))fail('No unassigned employees use that legacy department.',409);
   if(r)run('UPDATE org_departments SET name=?,name_key=?,code=?,code_key=?,parent_id=?,lead_employee_id=?,updated_at=? WHERE tenant=? AND id=?',name,nameKey,code,codeKey,parentId||null,lead||null,now(),t,x);
   else run('INSERT INTO org_departments(tenant,id,name,name_key,code,code_key,parent_id,lead_employee_id,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',t,x,name,nameKey,code,codeKey,parentId||null,lead||null,now());
   if(a==='adopt-department'||r?.name!==undefined&&r.name!==name){
    for(const e of employees(t)){
     const p=meta(e);
     if(p.departmentId===x||a==='adopt-department'&&!p.departmentId&&typeof p.department==='string'&&key(p.department.trim())===nameKey)
      change(u,{...e,tenant:t,module:'employees'},e.status,{...p,departmentId:x,department:name});
    }
   }
   return x;
  }
  if(a==='archive-department'){
   const r=department(t,d.id);
   if(one('SELECT id FROM employment_positions WHERE tenant=? AND department_id=? AND archived_at IS NULL LIMIT 1',t,r.id))fail('Archive or move active positions before archiving this department.',409);
   if(departments(t).some(d=>d.parent_id===r.id))fail('Move or archive its child departments first.',409);
   if(employees(t).some(e=>meta(e).departmentId===r.id))fail('Reassign its employees before archiving this department.',409);
   run('UPDATE org_departments SET archived_at=?,updated_at=? WHERE tenant=? AND id=?',now(),now(),t,r.id);
   return r.id;
  }
  if(a==='assign-department'||a==='set-manager'){
   const e=find(u,'employees',d.employeeId),p=meta(e);
   if(a==='set-manager'){if(!Object.hasOwn(d,'managerUserId'))fail('Choose a manager or explicitly clear the assignment.');return change(u,e,e.status,{...p,managerId:manager(u,e.id,d.managerUserId)});}
   if(!Object.hasOwn(d,'departmentId'))fail('Choose a department or explicitly clear the assignment.');
   const dep=opt(d.departmentId,64)?department(t,d.departmentId):null;
   return change(u,e,e.status,{...p,departmentId:dep?.id||'',department:dep?.name||''});
  }
  fail('Unsupported organisation action.',404);
 }
 return {read,act,manager};
}
