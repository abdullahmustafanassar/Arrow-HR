export function buildAccounts({all,one,run,fail,access,txt,now,listCapabilities}){
 const statusJoin='LEFT JOIN account_disables d ON d.tenant=u.tenant AND d.user_id=u.id';
 const byId=(tenant,id)=>one('SELECT u.id,u.role,u.employee_id,d.disabled_at FROM users u '+statusJoin+' WHERE u.tenant=? AND u.id=?',tenant,id);
 const normalizeRole=value=>{if(!['admin','manager','employee'].includes(value))fail('Choose a supported role.');return value;};
 function list(actor,{page=1,q=''}={}){
  access(actor,'admin');
  if(!Number.isSafeInteger(page)||page<1||page>100000)fail('Invalid page.');
  q=q===''?'':txt(q,120);
  const escaped='%'+q.replaceAll('!','!!').replaceAll('%','!%').replaceAll('_','!_')+'%';
  const pageSize=30, filter=` WHERE u.tenant=? AND (u.name LIKE ? ESCAPE '!' OR u.email LIKE ? ESCAPE '!')`, args=[actor.tenant,escaped,escaped];
  const total=one('SELECT COUNT(*) AS n FROM users u'+filter,...args).n;
  const pages=Math.max(1,Math.ceil(total/pageSize));page=Math.min(page,pages);
  const rows=all(`SELECT u.id,u.name,u.email,u.role,d.disabled_at,e.id AS employee_id,e.title AS employee_name,e.status AS employee_status FROM users u ${statusJoin} LEFT JOIN records e ON e.tenant=u.tenant AND e.module='employees' AND e.id=u.employee_id`+filter+' ORDER BY u.name COLLATE NOCASE,u.id LIMIT ? OFFSET ?',...args,pageSize,(page-1)*pageSize);
  const caps=listCapabilities(actor,rows.map(r=>r.id));
  return {page,pages,total,rows:rows.map(r=>({id:r.id,name:r.name,email:r.email,role:r.role,capabilities:caps.get(r.id),active:r.disabled_at==null,disabledAt:r.disabled_at??null,self:actor.id===r.id,employee:r.employee_id?{id:r.employee_id,name:r.employee_name,archived:r.employee_status==='archived'}:null}))};
 }
 function act(actor,action,data){
  access(actor,'admin');
  const target=byId(actor.tenant,txt(data.id,64));
  if(!target)fail('Account not found.',404);
  const requireOtherAdmin=()=>{
   if(actor.id===target.id)fail('You cannot remove your own administrator access.',409);
   if(target.role==='admin'&&!target.disabled_at){
    const n=one('SELECT COUNT(*) AS n FROM users u '+statusJoin+" WHERE u.tenant=? AND u.role='admin' AND d.disabled_at IS NULL",actor.tenant).n;
    if(n<=1)fail('Keep at least one active workspace administrator.',409);
   }
  };
  if(action==='set-role'){
   const role=normalizeRole(data.role);
   if(target.role===role)fail('This account already has that role.',409);
   if(target.role==='admin')requireOtherAdmin();
   run('UPDATE users SET role=? WHERE tenant=? AND id=?',role,actor.tenant,target.id);
  }else if(action==='deactivate'){
   if(target.disabled_at)fail('This account is already disabled.',409);
   requireOtherAdmin();
   run('INSERT INTO account_disables(tenant,user_id,disabled_at,disabled_by) VALUES(?,?,?,?)',actor.tenant,target.id,now(),actor.id);
  }else if(action==='reactivate'){
   if(!target.disabled_at)fail('This account is already active.',409);
   if(target.employee_id&&!one("SELECT id FROM records WHERE tenant=? AND module='employees' AND id=? AND status!='archived'",actor.tenant,target.employee_id))
    fail('Restore the linked employee record before reactivating this account.',409);
   run('DELETE FROM account_disables WHERE tenant=? AND user_id=?',actor.tenant,target.id);
  }else fail('Unknown account action.',404);
  run('DELETE FROM sessions WHERE user=?',target.id);
  return target.id;
 }
 return {list,act};
}
