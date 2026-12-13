import { DurableObject } from 'cloudflare:workers';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import {createCore} from './core.mjs';

const security={
 'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY',
 'Permissions-Policy':'geolocation=(self),camera=(),microphone=()',
 'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
};
function safeHeaders(extra={}){return new Headers({...security,...extra})}
function apiError(status,message){return Response.json({error:message},{status,headers:safeHeaders({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'})})}
let activeHashes=0;
async function kdf(pass,salt){
 if(activeHashes>=2)throw Object.assign(new Error('Please retry sign-in in a moment.'),{status:503});
 activeHashes++;
 try{return await new Promise((ok,bad)=>scrypt(pass,salt,64,{N:16384,r:8,p:1,maxmem:24*1024*1024},(err,key)=>err?bad(err):ok(key)))}
 finally{activeHashes--}
}
async function hashPassword(pass){
 const salt=randomBytes(16);return salt.toString('hex')+':'+(await kdf(pass,salt)).toString('hex')
}
async function verifyPassword(pass,value){
 if(!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(value))return false;
 const [salt,hash]=value.split(':');
 return timingSafeEqual(await kdf(pass,Buffer.from(salt,'hex')),Buffer.from(hash,'hex'));
}
export class HrPilotStore extends DurableObject {
 constructor(ctx,env){
  super(ctx,env);
  const storage=ctx.storage,sql=storage.sql;
  const db={
   exec:query=>sql.exec(query),
   prepare:query=>({
    all:(...args)=>sql.exec(query,...args).toArray(),
    get:(...args)=>sql.exec(query,...args).toArray()[0],
    run:(...args)=>sql.exec(query,...args).toArray()
   })
  };
  this.core=createCore({db,transaction:f=>storage.transactionSync(f),hostedPilot:true,
   inviteHashes:String(env.HR_PILOT_INVITE_HASHES||'').split(',').filter(s=>/^[a-f0-9]{64}$/.test(s)),
   hashPassword,verifyPassword});
 }
 async fetch(request){
  const url=new URL(request.url);
  const headers=Object.fromEntries(request.headers);
  headers.host=url.host;
  const req={method:request.method,url:url.pathname+url.search,headers,socket:{encrypted:url.protocol==='https:',remoteAddress:request.headers.get('CF-Connecting-IP')||'internal'},async *[Symbol.asyncIterator](){
   if(!request.body)return;
   for await(const bytes of request.body)yield Buffer.from(bytes);
  }};
  let status=200;let answer=null;const h=safeHeaders();
  const sink={
   headersSent:false,
   setHeader(k,v){h.delete(k);for(const x of Array.isArray(v)?v:[v])h.append(k,String(x))},
   getHeader(k){return k.toLowerCase()==='set-cookie'?h.getSetCookie():h.get(k)},
   writeHead(s,extra){status=s;if(extra)for(const [k,v] of Object.entries(extra))h.set(k,v);this.headersSent=true;return this},
   end(bytes){answer=bytes??null;return this}
  };
  try{
   await this.core.api(req,sink,url.pathname);
   return new Response(answer,{status,headers:h});
  }catch(e){
   return apiError(e.status||500,e.status?e.message:'Unable to process the request.');
  }
 }
}
export default {
 async fetch(request,env){
  const url=new URL(request.url), path=url.pathname;
  if(path.startsWith('/api/')){
   const len=Number(request.headers.get('Content-Length'));
   if(len>24000)return apiError(413,'Request is too large.');
   return env.HR_PILOT.getByName('isolated-hosted-pilot-v1').fetch(request);
  }
  if(!['GET','HEAD'].includes(request.method))return apiError(405,'Method not allowed.');
  if(['/portal','/portal/ar','/ar'].includes(path))return new Response(null,{status:308,headers:safeHeaders({Location:path+'/'+url.search})});
  const portal=['/portal/','/portal/ar/','/portal.html'].includes(path);
  const file=portal?'/portal.html':path==='/'?'/index.html':path==='/ar/'?'/ar.html':path;
  const asset=await env.ASSETS.fetch(new Request(new URL(file,request.url),{method:request.method}));
  const h=new Headers(asset.headers);for(const [k,v] of Object.entries(security))h.set(k,v);
  if(portal||url.hostname.endsWith('.workers.dev'))h.set('X-Robots-Tag','noindex, nofollow');
  if(portal)h.set('Cache-Control','private, no-store');
  return new Response(asset.body,{status:asset.status,headers:h});
 }
};
