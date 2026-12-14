// Local logical-isolation fixture. No invitation, enrolment, or production schema.
export function workspaceSwitchPreview({db,all,one,run,tx,cfg,add,pwd,random,id,now,fail}){
 const home='demo-admin', visitor='switch-preview-visitor', owner='switch-preview-owner';
 const targetTenant='switch-preview-workspace';
 db.exec(`
 CREATE TABLE preview_membership(principal TEXT PRIMARY KEY REFERENCES users(id),account TEXT NOT NULL UNIQUE REFERENCES users(id));
 CREATE TABLE preview_context(token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,principal TEXT NOT NULL REFERENCES users(id));
 CREATE TRIGGER preview_membership_removed AFTER DELETE ON preview_membership BEGIN
  DELETE FROM sessions WHERE token IN (SELECT token FROM preview_context WHERE principal=OLD.principal);
 END;
 CREATE TRIGGER preview_principal_changed AFTER UPDATE OF role,password,tenant ON users
 WHEN OLD.id='demo-admin' BEGIN
  DELETE FROM sessions WHERE token IN (SELECT token FROM preview_context WHERE principal=OLD.id);
 END;
 CREATE TRIGGER preview_principal_disabled AFTER INSERT ON account_disables
 WHEN NEW.user_id='demo-admin' BEGIN
  DELETE FROM sessions WHERE token IN (SELECT token FROM preview_context WHERE principal=NEW.user_id);
 END;`);
 tx(()=>{
  run('INSERT INTO workspaces VALUES(?,?,?,?,?)',targetTenant,'Harbour Labs (fictional)',JSON.stringify(cfg),'2099-01-01','demo');
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',visitor,targetTenant,'harbour-member@example.test','Lina Morgan','employee',pwd(random()),'E001');
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',owner,targetTenant,'harbour-admin@example.test','Nour Karim','admin',pwd('ArrowHR-Demo!2026'),'E002');
  add(targetTenant,'employees',visitor,'Lina Morgan','active',{department:'Research'},'E001');
  add(targetTenant,'employees',owner,'Nour Karim','active',{department:'Operations'},'E002');
  add(targetTenant,'payroll',owner,'Harbour payroll fixture','locked',{net:123},'shared-id');
 });
 const account=x=>one('SELECT * FROM users u WHERE id=? AND NOT EXISTS (SELECT 1 FROM account_disables d WHERE d.tenant=u.tenant AND d.user_id=u.id)',x);
 const link=()=>one('SELECT account FROM preview_membership WHERE principal=?',home)?.account;
 function principal(u,token){
  const p=one('SELECT principal FROM preview_context WHERE token=?',token)?.principal;
  if(u.id===visitor)return p===home&&link()===visitor&&account(home)?home:null;
  return p?null:u.id===home?home:null;
 }
 const workspaces=u=>{
  if(u.id!==home&&u.id!==visitor)return [];
  return all('SELECT id,name FROM workspaces WHERE id IN (?,?) ORDER BY name','demo',link()&&account(visitor)?targetTenant:'demo')
   .map(w=>({...w,active:w.id===u.tenant}));
 };
 const audit=(u,action,target)=>run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',u.tenant,id(),u.id,'workspace-membership',action,target,now());
 return {
  visitor,
  allowed(u,token){return u.id!==visitor||principal(u,token)===home;},
  control(u){return u.id===owner&&u.tenant===targetTenant&&u.role==='admin';},
  details(u){return {options:workspaces(u),...(this.control(u)?{fixtureGrant:link()===visitor}: {})};},
  grant(u,d){
   if(!this.control(u))fail('Not permitted.',403);
   if(typeof d.grant!=='boolean'||d.confirm!==true||Object.keys(d).some(k=>!['grant','confirm'].includes(k)))fail('Explicit confirmation required.',400);
   if(d.grant&&(!account(home)||!account(visitor)))fail('Fixture account unavailable.',409);
   if(d.grant===Boolean(link()))return this.details(u);
   if(d.grant)run('INSERT INTO preview_membership VALUES(?,?)',home,visitor);
   else run('DELETE FROM preview_membership WHERE principal=?',home);
   audit(u,d.grant?'grant-fixture':'revoke-fixture',visitor);
   return this.details(u);
  },
  reset(p){
   run('DELETE FROM sessions WHERE user=? OR token IN (SELECT token FROM preview_context WHERE principal=?)',p,p);
  },
  switch(u,oldToken,selector,newToken){
   const p=principal(u,oldToken);
   const s=one('SELECT expires FROM sessions WHERE token=? AND user=? AND expires>?',oldToken,u.id,Date.now());
   if(!s||!p)fail('Workspace not found.',404);
   const next=selector==='demo'?account(home):selector===targetTenant&&link()===visitor?account(visitor):null;
   if(!next||next.tenant!==selector||selector===u.tenant)fail('Workspace not found.',404);
   this.reset(p);
   run('INSERT INTO sessions VALUES(?,?,?)',newToken,next.id,s.expires);
   if(next.id===visitor)run('INSERT INTO preview_context VALUES(?,?)',newToken,p);
   audit(u,'switch-out',u.id);audit(next,'switch-in',next.id);
   return Math.floor((s.expires-Date.now())/1000);
  }
 };
}
