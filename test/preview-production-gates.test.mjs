import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';

// Only stub the Cloudflare runtime base class; no platform storage is initialized.
const hook=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject%20%7B%7D'};
 return next(specifier,context);
}});
const {default:worker}=await import('../cloudflare.mjs');
hook.deregister();

test('the production gateway rejects fixtures before a workspace store is opened',async()=>{
 const noWorkspace={getByName(){assert.fail('A preview request must not open the hosted workspace store');}};
 const hosts=['https://hr.arrowsolutions-eg.com','https://untrusted.example','http://127.0.0.1'];
 for(const host of hosts)for(const path of ['/api/employee-documents','/api/employee-documents/download','/api/workspace-preview/memberships','/api/workspace-preview/prove']){
  const config={HR_PILOT:noWorkspace,...(!host.includes('127.0.0.1')?{HR_DOCUMENTS_FIXTURE:'1',HR_DOCUMENTS_BUCKET:{}}:{})};
  const r=await worker.fetch(new Request(host+path),config);
  assert.equal(r.status,404);
  assert.ok(r.headers.get('Cache-Control')?.includes('no-store'));
 }
 for(const env of [
  {HR_DOCUMENTS_FIXTURE_QUARANTINE:'1'},
  {HR_DOCUMENTS_FIXTURE_QUARANTINE:'unknown',HR_DOCUMENTS_PENDING_BUCKET:{}},
 ]){
  const r=await worker.fetch(new Request('http://127.0.0.1/api/employee-documents'),{
   HR_DOCUMENTS_FIXTURE:'1',HR_DOCUMENTS_BUCKET:{},HR_PILOT:noWorkspace,...env
  });
  assert.equal(r.status,404);
 }
 const prod=await worker.fetch(new Request('https://hr.arrowsolutions-eg.com/api/employee-documents'),{
  HR_DOCUMENTS_FIXTURE:'1',HR_DOCUMENTS_FIXTURE_QUARANTINE:'1',HR_DOCUMENTS_BUCKET:{},HR_DOCUMENTS_PENDING_BUCKET:{},HR_PILOT:noWorkspace
 });
 assert.equal(prod.status,404);
 let store;
 const r=await worker.fetch(new Request('http://127.0.0.1/api/employee-documents'),{
  HR_DOCUMENTS_FIXTURE:'1',HR_DOCUMENTS_BUCKET:{},
  HR_PILOT:{getByName(name){store=name;return {fetch(){return new Response(null,{status:401});}}}}
 });
 assert.equal(r.status,401);assert.equal(store,'isolated-document-fixtures-v1');
});
