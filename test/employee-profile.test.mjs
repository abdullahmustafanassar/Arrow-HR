import assert from 'node:assert/strict';
import test from 'node:test';
const fixtures={'JPEG': '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAMDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIUAqNf/2Q==', 'PNG': 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAADCAIAAADZSiLoAAAAF0lEQVR42mPU9ClgYGBgYGBgYoABBAsAGT0A6wrnOSkAAAAASUVORK5CYII=', 'WEBP': 'UklGRjQAAABXRUJQVlA4ICgAAACQAQCdASoDAAMAAUAmJYgCdLoAA5gA/vUnX+ZrY2eUR+N2WcN0gAAA'};
test('profile, photos and remembered sessions respect role and tenant boundaries',async()=>{
 process.env.ARROW_HR_DB=':memory:';process.env.ARROW_HR_DEMO='1';
 const {server}=await import('../server.mjs');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const client=()=>{let cookie='';return async(path,data)=>{
  const r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'content-type':'application/json',origin:base}:{})},body:data?JSON.stringify(data):undefined});
  cookie=r.headers.getSetCookie()[0]?.split(';')[0]||cookie;
  return [r.status,r.headers.get('content-type')?.startsWith('image/')?Buffer.from(await r.arrayBuffer()):await r.json(),r.headers];
 }};
 const admin=client(),employee=client(),manager=client(),other=client(),anon=client();
 const update=(c,d,action='update')=>c('/api/action',{module:'employees',action,data:d});
 const login=(c,who,remember,password='ArrowHR-Demo!2026')=>c('/api/login',{email:who,password,remember});
 const profile=r=>r[1].records.employees.find(x=>x.id==='E003').data;
 try {
  assert.match((await login(admin,'demo@arrowhr.example'))[2].getSetCookie()[0],/HttpOnly; SameSite=Lax; Max-Age=28800/);
  assert.match((await login(employee,'employee@arrowhr.example',true))[2].getSetCookie()[0],/HttpOnly; SameSite=Lax; Max-Age=2592000/);
  assert.match((await login(manager,'manager@arrowhr.example','true'))[2].getSetCookie()[0],/Max-Age=28800/);
  const [,changed]=await update(admin,{id:'E003',nameEn:'Fictional Profile',nameAr:'ملف اختباري',mobile:'+20 (111) 222-3344',facebook:'https://www.facebook.com/profile.php?id=123456&utm_source=tracking',twitter:'https://x.com/sample?tracking=yes',instagram:'https://www.instagram.com/example/',linkedin:'https://www.linkedin.com/in/sample/',email:'business-example@example.test',bio:'First line\nSecond line'});
  const details=changed.records.employees.find(x=>x.id==='E003').data;
  assert.equal(details.accountEmail,'employee@arrowhr.example');assert.equal(details.email,'business-example@example.test');
  assert.equal(details.nameAr,'ملف اختباري');assert.equal(details.mobile,'+201112223344');assert.equal(details.facebook,'https://www.facebook.com/profile.php?id=123456');assert.equal(details.twitter,'https://x.com/sample');
  assert.equal(profile(await employee('/api/state')).bio,'First line\nSecond line');
  assert.equal(profile(await employee('/api/state')).sessionCount,1);
  const scoped=profile(await manager('/api/state'));
  assert.equal(scoped.nameEn,'Fictional Profile');assert.equal(scoped.mobile,undefined);assert.equal(scoped.accountEmail,undefined);assert.equal(scoped.instagram,undefined);
  assert.equal((await update(employee,{id:'E003',mobile:'1234567'}))[0],403);
  assert.equal((await update(admin,{id:'E003',facebook:'https://www.facebook.com.example.test/test'}))[0],400);
  assert.equal((await update(admin,{id:'E003',instagram:'https://user@instagram.com/example'}))[0],400);
  assert.equal((await update(admin,{id:'E003',mobile:'555'}))[0],400);
  const photo='/api/employee-photo',id='E003';
  for(const [mime,name] of [['image/jpeg','JPEG'],['image/png','PNG'],['image/webp','WEBP']]){
   const up=await admin(photo,{id,mime,base64:fixtures[name]});
   assert.equal(up[0],200,JSON.stringify(up[1].error));assert.equal(profile(up).hasPhoto,true);
   assert.ok(!JSON.stringify(up[1]).includes(fixtures[name]));
   const own=await employee(photo+'?id='+id);
   assert.equal(own[0],200);assert.equal(own[2].get('cache-control'),'private, no-store');assert.equal(own[2].get('cross-origin-resource-policy'),'same-origin');
   assert.deepEqual(own[1],Buffer.from(fixtures[name],'base64'));
  }
  // Browser encoders append ICC colour profiles. Normalization drops them.
  const originalJpeg=Buffer.from(fixtures.JPEG,'base64'), payload=Buffer.from('ICC_PROFILE\0synthetic profile metadata');
  const jpegMarker=Buffer.from([255,226,0,payload.length+2]);
  const jpegIcc=Buffer.concat([originalJpeg.subarray(0,2),jpegMarker,payload,originalJpeg.subarray(2)]);
  assert.equal((await admin(photo,{id,mime:'image/jpeg',base64:jpegIcc.toString('base64')}))[0],200);
  assert.deepEqual((await employee(photo+'?id='+id))[1],originalJpeg);
  const originalWebp=Buffer.from(fixtures.WEBP,'base64'), riffHeader=Buffer.from(originalWebp.subarray(0,12));
  const iccChunk=Buffer.alloc(12);iccChunk.write('ICCP');iccChunk.writeUInt32LE(4,4);iccChunk.write('TEST',8);
  const webpIcc=Buffer.concat([riffHeader,iccChunk,originalWebp.subarray(12)]);webpIcc.writeUInt32LE(webpIcc.length-8,4);
  assert.equal((await admin(photo,{id,mime:'image/webp',base64:webpIcc.toString('base64')}))[0],200);
  assert.deepEqual((await employee(photo+'?id='+id))[1],originalWebp);
  assert.equal((await manager(photo+'?id=E003'))[0],200);
  assert.equal((await manager(photo+'?id=E001'))[0],404);
  assert.equal((await anon(photo+'?id=E003'))[0],401);
  assert.equal((await employee(photo,{id,remove:true}))[0],403);
  assert.equal((await admin(photo,{id,mime:'image/svg+xml',base64:fixtures.PNG}))[0],422);
  assert.equal((await admin(photo,{id,mime:'image/webp',base64:fixtures.PNG}))[0],422);
  assert.equal((await admin(photo,{id,mime:'image/png',base64:'A'.repeat(210000)}))[0],413);
  assert.equal((await other('/api/trial',{name:'Other Admin',company:'Other Tenant',email:'employee-profile-other@example.test',password:'OnlySynthetic123!!'}))[0],201);
  assert.equal((await other(photo+'?id=E003'))[0],404);
  assert.equal((await other(photo,{id,remove:true}))[0],404);
  assert.equal((await admin(photo,{id,remove:true}))[0],200);assert.equal((await employee(photo+'?id='+id))[0],404);
  assert.equal((await update(admin,{id:'E001',password:'TestOnlyLongPassword!'},'set-password'))[0],409);
  assert.equal((await update(other,{id:'E003',password:'TestOnlyLongPassword!'},'set-password'))[0],404);
  const reset=await update(admin,{id:'E003',password:'TestOnlyLongPassword!'},'set-password');
  assert.equal(reset[0],200);assert.ok(!JSON.stringify(reset[1]).includes('TestOnlyLongPassword!'));
  assert.equal((await employee('/api/state'))[0],401);
  assert.equal((await login(employee,'employee@arrowhr.example'))[0],401);
  assert.equal((await login(employee,'employee@arrowhr.example',false,'TestOnlyLongPassword!'))[0],200);
  assert.equal(reset[1].records.audit.find(x=>x.status==='employees'&&x.title==='set-password').data.target,'E003');
 }finally{server.close()}
});
