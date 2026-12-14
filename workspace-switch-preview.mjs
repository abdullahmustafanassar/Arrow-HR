// Loopback-only membership and invitation fixture. No email or production schema.
export function workspaceSwitchPreview({db,all,one,run,tx,cfg,add,pwd,random,hash,id,now,fail}){
 const home='demo-admin', visitor='switch-preview-visitor', owner='switch-preview-owner';
 const targetTenant='switch-preview-workspace';
 db.exec(`
 CREATE TABLE preview_membership(principal TEXT PRIMARY KEY REFERENCES users(id),account TEXT NOT NULL UNIQUE REFERENCES users(id));
 CREATE TABLE preview_invite (
  principal TEXT PRIMARY KEY REFERENCES users(id),
  account TEXT NOT NULL UNIQUE REFERENCES users(id),
  issuer TEXT NOT NULL REFERENCES users(id),
  digest TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL
 );
 CREATE TABLE preview_account_proof (
  digest TEXT PRIMARY KEY,
  invitation TEXT NOT NULL UNIQUE REFERENCES preview_invite(digest) ON DELETE CASCADE,
  session_token TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,
  expires INTEGER NOT NULL
 );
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
 END;
 CREATE TRIGGER preview_invite_account_changed AFTER UPDATE OF role,password,tenant,employee_id ON users
 BEGIN
  DELETE FROM preview_invite WHERE principal=OLD.id OR account=OLD.id OR issuer=OLD.id;
  DELETE FROM preview_membership WHERE account=OLD.id;
 END;
 CREATE TRIGGER preview_invite_account_disabled AFTER INSERT ON account_disables
 BEGIN
  DELETE FROM preview_invite WHERE principal=NEW.user_id OR account=NEW.user_id OR issuer=NEW.user_id;
  DELETE FROM preview_membership WHERE principal=NEW.user_id OR account=NEW.user_id;
 END;`);
 tx(()=>{
  run('INSERT INTO workspaces VALUES(?,?,?,?,?)',targetTenant,'Harbour Labs (fictional)',JSON.stringify(cfg),'2099-01-01','demo');
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',visitor,targetTenant,'harbour-member@example.test','Lina Morgan','employee',pwd('ArrowHR-Harbour!2026'),'E001');
  run('INSERT INTO users VALUES(?,?,?,?,?,?,?)',owner,targetTenant,'harbour-admin@example.test','Nour Karim','admin',pwd('ArrowHR-Demo!2026'),'E002');
  add(targetTenant,'employees',visitor,'Lina Morgan','active',{department:'Research'},'E001');
  add(targetTenant,'employees',owner,'Nour Karim','active',{department:'Operations'},'E002');
  add(targetTenant,'payroll',owner,'Harbour payroll fixture','locked',{net:123},'shared-id');
 });
 const account=x=>one('SELECT * FROM users u WHERE id=? AND NOT EXISTS (SELECT 1 FROM account_disables d WHERE d.tenant=u.tenant AND d.user_id=u.id)',x);
 const target=()=>{const u=account(visitor);return u?.role==='employee'&&u.tenant===targetTenant?u:null;};
 const invite=()=>one('SELECT * FROM preview_invite WHERE principal=?',home);
 const link=()=>one('SELECT account FROM preview_membership WHERE principal=?',home)?.account;
 function principal(u,token){
  const p=one('SELECT principal FROM preview_context WHERE token=?',token)?.principal;
  if(u.id===visitor)return p===home&&link()===visitor&&account(home)?home:null;
  return p?null:u.id===home?home:null;
 }
 const workspaces=u=>{
  if(u.id!==home&&(u.id!==visitor||!link()))return [];
  return all('SELECT id,name FROM workspaces WHERE id IN (?,?) ORDER BY name','demo',link()&&target()?targetTenant:'demo')
   .map(w=>({...w,active:w.id===u.tenant}));
 };
 const audit=(u,action,target)=>run('INSERT INTO audit VALUES(?,?,?,?,?,?,?)',u.tenant,id(),u.id,'workspace-membership',action,target,now());
 return {
  visitor,
  allowsLogin(u){return u.id!==visitor||!link()&&Boolean(target());},
  allowed(u,token){
   return u.id!==visitor||(link()?principal(u,token)===home:Boolean(target())&&!one('SELECT 1 FROM preview_context WHERE token=?',token));
  },
  control(u){return u.id===owner&&u.tenant===targetTenant&&u.role==='admin';},
  details(u){
   const state={options:workspaces(u)};
   if(this.control(u)){
    const pending=invite();
    state.fixtureGrant=link()===visitor;
    state.invitationExpires=pending&&pending.expires>Date.now()?new Date(pending.expires).toISOString():null;
   }
   if(u.id===home&&u.tenant==='demo'){state.canAcceptFixture=!link();state.canUnlinkFixture=link()===visitor;}
   if(u.id===visitor&&u.tenant===targetTenant&&!link())state.canProveFixture=true;
   return state;
  },
  manage(u,d){
   if(!this.control(u))fail('Not permitted.',403);
   if(d.confirm!==true||Object.keys(d).length!==2||!['issue','cancel','revoke'].includes(d.operation))fail('Explicit confirmation required.',400);
   if(d.operation==='issue'){
    if(link()||!account(home)||!target())fail('Fixture account unavailable.',409);
    const token=random(),expires=Date.now()+15*60*1000;
    run('DELETE FROM preview_invite WHERE principal=?',home);
    run('INSERT INTO preview_invite VALUES(?,?,?,?,?)',home,visitor,u.id,hash(token),expires);
    audit(u,'issue-fixture-invite',visitor);
    return {...this.details(u),code:token};
   }
   if(run('DELETE FROM preview_invite WHERE principal=?',home).changes) audit(u,'cancel-fixture-invite',visitor);
   if(d.operation==='revoke'&&run('DELETE FROM preview_membership WHERE principal=?',home).changes) audit(u,'revoke-fixture',visitor);
   return this.details(u);
  },
  prove(u,d,sessionToken){
   if(u.id!==visitor||u.tenant!==targetTenant||Object.keys(d).length!==1||
    typeof d.code!=='string'||!/^[a-f0-9]{64}$/.test(d.code)||link()||!target())fail('Invitation unavailable.',404);
   const row=invite(),issuer=row&&account(row.issuer);
   const session=one('SELECT expires FROM sessions WHERE token=? AND user=? AND expires>?',sessionToken,visitor,Date.now());
   if(!row||row.digest!==hash(d.code)||row.expires<=Date.now()||row.account!==u.id||!issuer||!this.control(issuer)||!session)fail('Invitation unavailable.',404);
   const proof=random(),expires=Math.min(row.expires,session.expires,Date.now()+5*60*1000);
   run('DELETE FROM preview_account_proof WHERE invitation=?',row.digest);
   run('INSERT INTO preview_account_proof VALUES(?,?,?,?)',hash(proof),row.digest,sessionToken,expires);
   audit(u,'confirm-fixture-account',u.id);
   return {proof};
  },
  accept(u,d){
   if(u.id!==home||u.tenant!=='demo'||Object.keys(d).length!==2||
    ![d.code,d.proof].every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)))fail('Invitation unavailable.',404);
   const row=invite(),active=target(),issuer=row&&account(row.issuer);
   if(!row||row.expires<=Date.now()||row.account!==visitor||!active||!issuer||!this.control(issuer)||link())fail('Invitation unavailable.',404);
   const proof=one(`SELECT p.digest FROM preview_account_proof p JOIN sessions s ON s.token=p.session_token
    WHERE p.digest=? AND p.invitation=? AND p.expires>? AND s.expires>? AND s.user=?`,
    hash(d.proof),row.digest,Date.now(),Date.now(),visitor);
   if(!proof||!run('DELETE FROM preview_invite WHERE principal=? AND digest=? AND expires>?',u.id,hash(d.code),Date.now()).changes)fail('Invitation unavailable.',404);
   run('INSERT INTO preview_membership VALUES(?,?)',u.id,active.id);
   run('DELETE FROM sessions WHERE user=?',visitor);
   audit(u,'accept-fixture-invite',u.id);
   audit(active,'activate-fixture-membership',active.id);
   return this.details(u);
  },
  mayUnlink(u){return u.id===home&&u.tenant==='demo'&&link()===visitor;},
  unlink(u){
   if(!this.mayUnlink(u))fail('Linked workspace not found.',404);
   run('DELETE FROM preview_invite WHERE principal=?',home);
   run('DELETE FROM preview_membership WHERE principal=? AND account=?',home,visitor);
   // The unlink is not an account disable or credential reset. Preserve tenant records.
   audit(u,'unlink-fixture',u.id);
   const destination=account(visitor);
   if(destination)audit(destination,'unlink-fixture',destination.id);
   return this.details(u);
  },
  reset(p){
   run('DELETE FROM sessions WHERE user=? OR token IN (SELECT token FROM preview_context WHERE principal=?)',p,p);
  },
  switch(u,oldToken,selector,newToken){
   const p=principal(u,oldToken);
   const s=one('SELECT expires FROM sessions WHERE token=? AND user=? AND expires>?',oldToken,u.id,Date.now());
   if(!s||!p)fail('Workspace not found.',404);
   const next=selector==='demo'?account(home):selector===targetTenant&&link()===visitor?target():null;
   if(!next||next.tenant!==selector||selector===u.tenant)fail('Workspace not found.',404);
   this.reset(p);
   run('INSERT INTO sessions VALUES(?,?,?)',newToken,next.id,s.expires);
   if(next.id===visitor)run('INSERT INTO preview_context VALUES(?,?)',newToken,p);
   audit(u,'switch-out',u.id);audit(next,'switch-in',next.id);
   return Math.floor((s.expires-Date.now())/1000);
  }
 };
}
