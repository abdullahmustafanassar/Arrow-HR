import assert from 'node:assert/strict';
import test from 'node:test';

test('exact legal entity grants are read-only, confidential and immediately revocable',async()=>{
 process.env.ARROW_HR_DB=':memory:';process.env.ARROW_HR_DEMO='1';
 const {server}=await import('../server.mjs');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const client=()=>{let cookie='';return async(path,data)=>{
  const r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin:base}:{})},body:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;return [r.status,await r.json()];
 }};
 const a=client(),m=client(),e=client(),b=client(),anon=client();
 const ent=(c,s='')=>c('/api/legal-entities'+s),reg=(c,s='')=>c('/api/legal-entity-access'+s);
 const run=(c,action,data,module='legal-entity-access')=>c('/api/action',{module,action,data});
 const ok=async(...args)=>{const [s,body]=await run(...args);assert.equal(s,200,JSON.stringify(body.error));return body;};
 const actor='demo-manager';
 async function loginManager(){return m('/api/login',{email:'manager@arrowhr.example',password:'ArrowHR-Demo!2026'});}
 async function makeEntity(name,code,parentId){await ok(a,'create-entity',{name,code,country:'EG',parentId},'legal-entities');return (await ent(a,'?q='+code))[1].items[0];}
 async function makePosition(title,code,entityId,departmentId){await ok(a,'create-position',{title,code,entityId,departmentId},'legal-entities');return (await ent(a,'?view=positions&q='+code))[1].items[0];}
 try{
  for(const [c,email] of [[a,'demo@arrowhr.example'],[m,'manager@arrowhr.example'],[e,'employee@arrowhr.example']])
   assert.equal((await c('/api/login',{email,password:'ArrowHR-Demo!2026'}))[0],200);
  assert.equal((await b('/api/trial',{name:'Foreign Admin',company:'Foreign Team',email:'foreign-entity-grant@example.test',password:'OnlySynthetic123!!'}))[0],201);
  assert.equal((await reg(anon))[0],401);assert.equal((await ent(m))[0],403);assert.equal((await ent(e))[0],403);
  assert.equal((await reg(e))[1].canViewEntities,false);
  assert.deepEqual((await reg(m))[1],{epoch:0,canManage:false,canViewEntities:false,canViewPositions:false,canViewAssignments:false,entityId:null,items:[],nextCursor:null});
  assert.equal((await reg(m,'?view=managers'))[0],403);
  assert.equal((await reg(a,'?view=managers&q=Omar'))[1].items[0].id,actor);
  const parent=await makeEntity('Confidential parent','PARENT');
  const child=await makeEntity('Permitted legal entity','CHILD',parent.id);
  const grand=await makeEntity('Confidential subsidiary','GRAND',child.id);
  const other=await makeEntity('Confidential sibling','SIBLING',parent.id);
  const org=(await ok(a,'create-department',{name:'Confidential department'},'organisation')).organisation;
  const dep=org.departments.find(x=>x.name==='Confidential department');
  const staff=await makePosition('Permitted position','POS1',child.id,dep.id);
  const parentStaff=await makePosition('Confidential parent position','PPOS',parent.id,dep.id);
  const grandStaff=await makePosition('Confidential descendant position','GPOS',grand.id,dep.id);
  assert.equal((await run(b,'grant',{entityId:child.id,managerId:actor,confirm:true}))[0],404);
  assert.equal((await run(a,'grant',{entityId:child.id,managerId:'demo-employee',confirm:true}))[0],404);
  assert.equal((await run(a,'grant',{entityId:child.id,managerId:actor}))[0],409);
  assert.equal((await run(m,'grant',{entityId:child.id,managerId:actor,confirm:true}))[0],403);
  await ok(a,'grant',{entityId:child.id,managerId:actor,confirm:true});
  const cap=(await reg(m))[1];assert.equal(cap.epoch,1);assert.equal(cap.entityId,child.id);assert.equal(cap.canViewEntities,true);
  assert.equal(cap.canViewAssignments,false);assert.deepEqual(cap.items,[]);assert.equal((await m('/api/state'))[1].entityAccess.epoch,1);assert.equal((await m('/api/session'))[1].entityAccess.entityId,child.id);
  assert.deepEqual((await reg(a,'?view=managers&q=Omar'))[1].items,[]);
  const grant=(await reg(a,'?status=active'))[1].items[0];assert.equal(grant.entityName,'Permitted legal entity');
  assert.equal((await run(a,'grant',{entityId:other.id,managerId:actor,confirm:true}))[0],409);
  assert.equal((await run(a,'grant',{entityId:child.id,managerId:actor,confirm:true}))[0],409);
  const v=(await ent(m))[1];assert.equal(v.items.length,1);assert.equal(v.items[0].id,child.id);
  assert.equal(v.items[0].parentId,null);assert.equal(v.items[0].parentName,null);assert.equal(v.items[0].canChangeCountry,false);
  assert.equal((await ent(m,'?id='+child.id))[0],200);
  assert.equal((await ent(m,'?id='+parent.id))[0],404);
  assert.deepEqual((await ent(m,'?q=Confidential'))[1].items,[]);
  const positions=(await ent(m,'?view=positions&entityId='+child.id))[1].items;
  assert.equal(positions.length,1);assert.equal(positions[0].id,staff.id);assert.equal(positions[0].departmentId,null);assert.equal(positions[0].departmentName,null);
  for(const pos of [parentStaff,grandStaff])assert.equal((await ent(m,'?view=positions&id='+pos.id))[0],404);
  assert.equal((await ent(m,'?view=positions&entityId='+other.id))[0],404);
  assert.equal((await ent(m,'?view=assignments&entityId='+child.id))[0],403);
  assert.equal((await run(m,'update-entity',{id:child.id,name:'Attempted write'},'legal-entities'))[0],403);
  assert.equal((await run(b,'revoke',{id:grant.id,confirm:true}))[0],404);
  assert.deepEqual((await reg(b))[1].items,[]);
  await ok(a,'revoke',{id:grant.id,confirm:true});
  const revoked=(await reg(m))[1];assert.equal(revoked.epoch,2);assert.equal(revoked.canViewEntities,false);
  assert.equal((await ent(m,'?id='+child.id))[0],403);
  const present=await m('/api/session');assert.equal(present[0],200);assert.equal(present[1].entityAccess.canViewEntities,false);
  assert.equal((await reg(a,'?status=revoked'))[1].items[0].id,grant.id);
  assert.equal((await run(a,'revoke',{id:grant.id,confirm:true}))[0],409);
  await ok(a,'grant',{entityId:child.id,managerId:actor,confirm:true});
  await ok(a,'set-role',{id:actor,role:'employee'},'users');
  assert.equal((await reg(m))[0],401);
  await ok(a,'set-role',{id:actor,role:'manager'},'users');
  assert.equal((await loginManager())[0],200);
  assert.equal((await reg(m))[1].canViewEntities,false);
  await ok(a,'grant',{entityId:child.id,managerId:actor,confirm:true});
  await ok(a,'deactivate',{id:actor},'users');
  await ok(a,'reactivate',{id:actor},'users');
  assert.equal((await loginManager())[0],200);
  assert.equal((await ent(m))[0],403);
  const empty=await makeEntity('Archivable scope','ARCH');
  await ok(a,'grant',{entityId:empty.id,managerId:actor,confirm:true});
  await ok(a,'archive-entity',{id:empty.id},'legal-entities');
  assert.equal((await ent(m))[0],403);
  const audit=(await a('/api/state'))[1].records.audit.filter(r=>r.status==='legal-entity-access');
  for(const expected of ['grant','revoke','revoke:account-access-change','revoke:entity-archive'])
   assert.ok(audit.some(r=>r.title===expected));
  const all=(await reg(a,'?limit=2'))[1];assert.equal(all.items.length,2);assert.ok(all.nextCursor);
  assert.equal((await reg(b,'?limit=2&cursor='+all.nextCursor))[0],400);
  assert.equal((await reg(a,'?limit=2&cursor='+all.nextCursor))[1].items.length,2);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
