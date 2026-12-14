import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makeDemoIntake} from '../demo-intake.mjs';

const origin='https://hr.example.test',token='79'.repeat(32);
const prefs={country:'Egypt',preferredDate:'2027-01-02',preferredTime:'15:00',timezone:'Africa/Cairo'};
const form={name:'Fictional Person',company:'Example Organisation',email:'hr@example.test',headcount:'2100',locale:'en',...prefs};
const post=newData=>new Request(origin+'/api/demo-request',{method:'POST',body:JSON.stringify(newData),headers:{origin,'content-type':'application/json','CF-Connecting-IP':'192.0.2.8'}});
const op=(id='',method='GET',key=token)=>new Request(origin+'/api/demo-requests'+(id?'/'+id:''),{method,headers:key?{authorization:'Bearer '+key}:{}});
const fixture=(secret=token)=>{
 const db=new DatabaseSync(':memory:');let time=Date.parse('2027-01-01T00:00:00Z');const alarms=[];
 const a=makeDemoIntake({db,origin,token:secret,clock:()=>time,schedule:async t=>alarms.push(t),transaction:f=>{
  db.exec('BEGIN');try{const result=f();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}
 }});
 return {...a,alarms,advance:days=>{time+=days*86400000}};
};
test('unconfigured intake fails closed and hides the operator route',async()=>{
 const a=fixture('not configured');const r=await a.fetch(post(form));
 assert.equal(r.status,503);assert.equal((await r.json()).code,'DEMO_UNAVAILABLE');
 assert.equal((await a.fetch(op())).status,404);
});
test('accepts a valid preference, returns an opaque receipt without applicant details',async()=>{
 const a=fixture();const r=await a.fetch(post(form));assert.equal(r.status,201);
 const body=await r.json();assert.deepEqual(Object.keys(body),['id']);assert.match(body.id,/^[a-f0-9-]{36}$/);
 assert.ok(a.alarms.length);
 const dup=await a.fetch(post({...form,email:'HR@EXAMPLE.TEST'}));assert.equal(dup.status,200);assert.equal((await dup.json()).id,body.id);
 assert.equal((await a.fetch(op('', 'GET',null))).status,404);
 assert.equal((await a.fetch(op('', 'GET','65'.repeat(32)))).status,404);
 const list=await a.fetch(op());assert.match(list.headers.get('cache-control'),/no-store/);
 const rec=(await list.json()).requests[0];assert.equal(rec.headcount,2100);assert.equal(rec.preferred_time,'15:00');assert.equal(rec.handled,null);
 assert.equal((await a.fetch(op(body.id,'PATCH'))).status,200);
 assert.ok((await (await a.fetch(op())).json()).requests[0].handled);
 assert.equal((await a.fetch(op(body.id,'DELETE'))).status,204);
 assert.deepEqual((await (await a.fetch(op())).json()).requests,[]);
});
test('rejects cross-origin, invalid dates, missing time zone, invalid phone and suspicious inputs',async()=>{
 const a=fixture();const cross=new Request(origin+'/api/demo-request',{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:JSON.stringify(form)});
 assert.equal((await a.fetch(cross)).status,403);
 for(const patch of [{headcount:0},{headcount:3.5},{email:'a@b'},{headcount:1000001},{preferredDate:'2027-02-30'},{preferredDate:'2026-12-01'},{preferredTime:'25:00'},{timezone:'Wrong/Zone'},{phone:'1234'},{companyWebsite:'javascript:alert(1)'},{website:'filled'},{employeeData:'unrequested'}])assert.equal((await a.fetch(post({...form,...patch}))).status,400,JSON.stringify(patch));
 assert.equal((await a.fetch(post({...form, company:'X'.repeat(4200)}))).status,413);
});
test('uses bounded request volume and expires lead records after 90 days',async()=>{
 const a=fixture();
 for(let i=0;i<8;i++)assert.equal((await a.fetch(post({...form,email:'example'+i+'@example.test'}))).status,201);
 assert.equal((await a.fetch(post({...form,email:'example8@example.test'}))).status,429);
 a.advance(90);a.prune();
 assert.equal((await (await a.fetch(op())).json()).requests.length,0);
});
