import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {createServer,request} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from '../core.mjs';

async function fixture(on,fn){
 const db=new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys=ON;');
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const q=f();db.exec('COMMIT');return q;}catch(e){db.exec('ROLLBACK');throw e;}};
 const {api,json}=createCore({db,transaction:tx,DEMO:true,switchFixture:on});
 const server=createServer(async(req,res)=>{
  try{await api(req,res,new URL(req.url,'http://localhost').pathname);}
  catch(e){json(res,e.status||500,{error:e.status?e.message:'Unexpected failure.'});}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const root='http://127.0.0.1:'+server.address().port;
 async function call(path,cookie='',data,origin=root){
  const r=await fetch(root+'/api/'+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin}:{})},body:data?JSON.stringify(data):undefined});
  return {status:r.status,out:await r.json(),cookie:r.headers.getSetCookie()[0]?.split(';')[0]};
 }
 const login=async(email)=>{const r=await call('login','',{email,password:'ArrowHR-Demo!2026'});assert.equal(r.status,200);return r.cookie;};
 try{await fn({db,root,call,login});}finally{await new Promise(r=>server.close(r));db.close();}
}
const preview='workspace-preview/';
const into={workspace:'switch-preview-workspace'};
const manage=operation=>({operation,confirm:true});
test('normal portal sign-in works with the preview and its storage off',()=>fixture(false,async({db,call,login})=>{
 const a=await login('demo@arrowhr.example');
 assert.equal((await call('session',a)).out.user.role,'admin');
 assert.equal((await call(preview+'memberships',a)).status,404);
 assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name LIKE 'preview_%'").get().n,0);
}));
test('workspace switching is explicit, scoped and atomic across competing switches and revocations',()=>fixture(true,async({db,root,call,login})=>{
 const admin=await login('harbour-admin@example.test');
 let home=await login('demo@arrowhr.example');
 const nonmember=await login('employee@arrowhr.example');
 assert.equal((await call(preview+'memberships')).status,401);
 assert.deepEqual((await call(preview+'memberships',nonmember)).out,{options:[]});
 assert.equal((await call(preview+'memberships',home)).out.options.length,1);
 assert.equal((await call(preview+'switch',home,into)).status,404);
 assert.equal((await call(preview+'invitation',home,manage('issue'))).status,403);
 assert.equal((await call(preview+'invitation',admin,{operation:'issue'})).status,400);
 assert.equal((await call(preview+'invitation',admin,manage('issue'),'https://different.example')).status,403);
 const issue=async()=>{const r=await call(preview+'invitation',admin,manage('issue'));assert.equal(r.status,200);assert.match(r.out.code,/^[a-f0-9]{64}$/);return r.out.code;};
 const accept=(code,cookie=home)=>call(preview+'accept',cookie,{code});
 const cancelled=await issue();
 assert.equal((await call(preview+'invitation',admin,manage('cancel'))).status,200);
 assert.equal((await accept(cancelled)).status,404);
 const expired=await issue();
 db.prepare('UPDATE preview_invite SET expires=0').run();
 assert.equal((await accept(expired)).status,404);
 const replaced=await issue();
 const code=await issue();
 assert.notEqual(replaced,code);
 assert.equal(db.prepare('SELECT digest FROM preview_invite').get().digest,createHash('sha256').update(code).digest('hex'));
 assert.equal((await accept(replaced)).status,404);
 assert.equal((await accept(code,nonmember)).status,404);
 assert.equal((await call(preview+'accept',home,{code,role:'admin'})).status,404);
 assert.equal((await call(preview+'accept',home,{code},'https://different.example')).status,403);
 assert.equal((await call(preview+'switch',home,into)).status,404);
 const acceptRace=await Promise.all([accept(code),accept(code)]);
 assert.deepEqual(acceptRace.map(r=>r.status).sort(),[200,404]);
 assert.equal(db.prepare('SELECT count(*) AS n FROM preview_invite').get().n,0);
 assert.equal((await call('session',home)).out.workspace.id,'demo');
 assert.deepEqual((await call(preview+'memberships',home)).out.options.map(w=>w.id).sort(),['demo','switch-preview-workspace']);
 assert.equal((await call(preview+'switch',nonmember,into)).status,404);
 const results=await Promise.all([call(preview+'switch',home,into),call(preview+'switch',home,into)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,401]);
 let away=results.find(r=>r.status===200).cookie;
 assert.equal((await call('state',home)).status,401);
 const b=await call('state',away);
 assert.equal(b.out.workspace.id,'switch-preview-workspace');
 assert.equal(b.out.user.role,'employee');
 assert.equal(b.out.records.employees.length,1);
 assert.equal(b.out.records.employees[0].id,'E001');
 assert.equal(b.out.records.employees[0].data.department,'Research');
 assert.equal(b.out.records.payroll.length,0);
 assert.equal((await call('users',away)).status,403);
 assert.equal((await call('access-audit',away)).status,403);
 assert.equal((await call('action',away,{module:'settings',action:'preview-policy',data:{country:'EG'}})).status,403);
 const back=await call(preview+'switch',away,{workspace:'demo'});
 assert.equal(back.status,200);
 assert.equal((await call('state',away)).status,401);
 home=back.cookie;
 assert.equal((await call('state',home)).out.user.role,'admin');

 // Start an authenticated settings request, but withhold its final byte until after switching.
 const data=JSON.stringify({module:'settings',action:'preview-policy',data:{country:'EG'}});
 let delayed;
 const observed=new Promise((resolve,reject)=>{
  delayed=request(root+'/api/action',{method:'POST',headers:{cookie:home,origin:root,'content-type':'application/json','content-length':Buffer.byteLength(data)}},r=>{r.resume();resolve(r.statusCode)});
  delayed.on('error',reject);delayed.write(data.slice(0,-1));
 });
 await new Promise(r=>setTimeout(r,40));
 away=(await call(preview+'switch',home,into)).cookie;
 assert.ok(away);
 delayed.end(data.at(-1));
 assert.equal(await observed,401);
 assert.equal((await call(preview+'invitation',admin,manage('revoke'))).status,200);
 assert.equal((await call('state',away)).status,401);
 assert.equal((await call(preview+'switch',away,{workspace:'demo'})).status,401);
 home=await login('demo@arrowhr.example');
 assert.equal((await call(preview+'switch',home,into)).status,404);
 assert.equal((await accept(await issue())).status,200);
 away=(await call(preview+'switch',home,into)).cookie;
 assert.ok(away);
 db.prepare("UPDATE users SET password='fixture-invalidated' WHERE id='demo-admin'").run();
 assert.equal((await call('state',away)).status,401);
 assert.equal((await call('state',admin)).out.user.role,'admin');
 const log=db.prepare("SELECT action FROM audit WHERE module='workspace-membership'").all().map(x=>x.action);
 assert.ok(log.includes('accept-fixture-invite')&&log.includes('revoke-fixture'));
 assert.ok(!JSON.stringify(log).includes(code));
}));
