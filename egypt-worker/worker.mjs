import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createCore } from '../core.mjs';

export const reviewHost = 'egypt-pilot.hr.arrowsolutions-eg.com';
const origin='https://'+reviewHost, internal='https://127.0.0.1';
const api=new Set([
  '/api/session','/api/state','/api/login','/api/logout','/api/action','/api/employees',
  '/api/legal-entities','/api/legal-entity-access','/api/workflow-tasks','/api/workflow-assignees',
  '/api/attendance-register','/api/leave-register','/api/payroll-review','/api/access-audit','/api/users',
  ...['memberships','invitation','prove','accept','switch','unlink'].map(x=>'/api/workspace-preview/'+x),
]);
const asset=/^\/(?:arrow-hr\.svg|portal(?:-[a-z-]+)?\.(?:css|js)|assets\/(?:[a-z0-9-]+\/)*[a-z0-9_.-]+\.(?:svg|woff2|ttf))$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const day=24*60*60*1000, requestMax=24_000, pageBudget=3_000_000;
const notice='<p role="note">Synthetic Egypt pilot. Use fictional records only. / نسخة تجريبية ببيانات وهمية فقط.</p>';
function security(init){
  const h=new Headers(init);
  for(const [key,value] of Object.entries({
    'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff',
    'X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Permissions-Policy':'geolocation=(self), camera=(), microphone=()',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
  }))h.set(key,value);
  return h;
}
function error(status,msg){
  return new Response(JSON.stringify({error:msg}),{status,headers:security({'Content-Type':'application/json; charset=utf-8'})});
}
const missing=()=>error(404,'Not found.');
const denied=()=>error(403,'Access denied.');
function policy(env){
  const issuer=String(env.EGYPT_REVIEW_ISSUER||''),
    audience=String(env.EGYPT_REVIEW_AUD||''),
    reviewers=String(env.EGYPT_REVIEW_SUBS||'').split(',').map(x=>x.trim());
  if(!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/.test(issuer)||
     !/^[a-f0-9]{64}$/.test(audience)||reviewers.length>8||!reviewers.every(x=>uuid.test(x))||
     new Set(reviewers).size!==reviewers.length)return null;
  return {issuer,audience,reviewers};
}
async function boundedBody(request){
  const n=Number(request.headers.get('Content-Length')||0);
  if(!Number.isFinite(n)||n<0||n>requestMax) return null;
  if(!request.body)return new Uint8Array();
  const reader=request.body.getReader(),chunks=[];
  let size=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      if((size+=value.byteLength)>requestMax){await reader.cancel();return null;}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const result=new Uint8Array(size);
  for(let i=0,offset=0;i<chunks.length;offset+=chunks[i++].byteLength)result.set(chunks[i],offset);
  return result;
}
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),v=>v.toString(16).padStart(2,'0')).join('');
// Only the workerd test bundle injects local fixture verification, never the deployment entry point or environment.
export function buildReviewWorker(verifyForTest){
  let lastIssuer='', jwks;
  const verify=verifyForTest ?? ((token,settings)=>{
    if(lastIssuer!==settings.issuer){
      jwks=createRemoteJWKSet(new URL('/cdn-cgi/access/certs',settings.issuer),{timeoutDuration:3000,cooldownDuration:30000});
      lastIssuer=settings.issuer;
    }
    return jwtVerify(token,jwks,{issuer:settings.issuer,audience:settings.audience,algorithms:['RS256'],
      requiredClaims:['iss','aud','exp','iat','nbf','sub'],maxTokenAge:'1h'});
  });
  return {
    async fetch(request,env){
      const url=new URL(request.url), path=url.pathname, method=request.method;
      if(url.origin!==origin)return missing();
      const settings=policy(env);
      const token=request.headers.get('Cf-Access-Jwt-Assertion');
      if(!settings||!token||token.length>8192||token.includes(','))return denied();
      let sub;
      try{
        const {payload}=await verify(token,settings);
        if(payload.type!=='app'||!settings.reviewers.includes(payload.sub)||typeof payload.email!=='string'||!payload.email.includes('@'))return denied();
        sub=payload.sub;
      }catch{return denied();}
      if(api.has(path) && ['GET','POST'].includes(method)){
        if(method==='POST'&&request.headers.get('Origin')!==origin)return denied();
        const bytes=method==='POST'?await boundedBody(request):undefined;
        if(bytes===null)return error(413,'Request is too large.');
        const name=await hash(settings.audience+':'+sub);
        const h=new Headers();
        const cookies=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>/^(arrow_hr|arrow_device)=/.test(x)).join('; ');
        if(cookies)h.set('Cookie',cookies);
        if(method==='POST'){
          h.set('Content-Type',request.headers.get('Content-Type')||'');
          h.set('Origin',internal);
        }
        const target=env.EGYPT_REVIEWER_STATE.getByName(name);
        return target.fetch(new Request(internal+path+url.search,{method,headers:h,body:bytes}));
      }
      if(!['GET','HEAD'].includes(method))return missing();
      if(['/','/ar/','/portal','/portal/ar'].includes(path))
        return new Response(null,{status:308,headers:security({Location:(path==='/ar/'||path==='/portal/ar'?'/portal/ar/':'/portal/')+url.search})});
      const portal=path==='/portal/'||path==='/portal/ar/';
      if(!portal&&!asset.test(path))return missing();
      const a=await env.REVIEW_ASSETS.fetch(new Request(origin+(portal?'/portal.html':path),{method}));
      if(a.status!==200)return missing();
      const headers=security(a.headers);
      if(!portal||method==='HEAD')return new Response(a.body,{status:200,headers});
      headers.delete('Content-Length'); headers.delete('ETag');
      // HEAD responses use normal asset metadata; GET explicitly marks all fixture pages.
      return new Response((await a.text()).replace('<body>','<body>'+notice),{status:200,headers});
    }
  };
}
export default buildReviewWorker();
export class EgyptReviewerState extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.state=ctx.storage;}
  async prepare(){
    const now=Date.now(),storage=this.state;
    const expiry=storage.kv.get('synthetic-expiry');
    if(expiry && expiry<=now){
      await storage.deleteAll();
      this.service=null;
    }
    if(!expiry||expiry<=now){
      await storage.setAlarm(now+day);
      storage.kv.put('synthetic-expiry',now+day);
    }
    if(!this.service){
      const sql=storage.sql;
      const db={exec:q=>sql.exec(q),prepare:q=>({
        all:(...args)=>sql.exec(q,...args).toArray(),get:(...args)=>sql.exec(q,...args).toArray()[0],
        run:(...args)=>sql.exec(q,...args).toArray()
      })};
      this.service=createCore({db,transaction:f=>storage.transactionSync(f),DEMO:true,switchFixture:true,learningPilot:true,originOverride:internal});
    }
  }
  async alarm(){
    return this.ctx.blockConcurrencyWhile(async()=>{
      const expiry=this.state.kv.get('synthetic-expiry');
      if(expiry && expiry>Date.now()){await this.state.setAlarm(expiry);return;}
      await this.state.deleteAll(); this.service=null;
    });
  }
  async fetch(request){
    const url=new URL(request.url),path=url.pathname;
    if(url.origin!==internal||!api.has(path)||!['GET','POST'].includes(request.method))return missing();
    // Preview only, single reviewer. Serialize against expiry/alarm and bound mutation work.
    return this.ctx.blockConcurrencyWhile(async()=>{
      await this.prepare();
      if(request.method==='POST'){
        if(request.headers.get('Origin')!==internal)return denied();
        if(this.state.sql.databaseSize>=pageBudget)return error(507,'Synthetic preview quota reached; wait for the scheduled reset.');
        const hour=Math.floor(Date.now()/3_600_000);
        const writes=this.state.kv.get('writes-this-hour');
        const count=(writes?.hour===hour?writes.count:0)+1;
        if(count>120)return error(429,'Synthetic preview request quota reached; retry next hour.');
        this.state.kv.put('writes-this-hour',{hour,count});
      }
      const headers=Object.fromEntries(request.headers);
      const req={method:request.method,url:path+url.search,headers,socket:{encrypted:true,remoteAddress:'synthetic-reviewer'},
        async *[Symbol.asyncIterator](){if(request.body)for await(const part of request.body)yield Buffer.from(part);}
      };
      const h=security();let status=200,body=null;
      const sink={headersSent:false,setHeader(k,v){h.delete(k);for(const x of Array.isArray(v)?v:[v])h.append(k,String(x));},
        getHeader(k){return k.toLowerCase()==='set-cookie'?h.getSetCookie():h.get(k);},
        writeHead(s){status=s;this.headersSent=true;return this;},
        end(answer){body=answer??null;return this;}};
      try{
        await this.service.api(req,sink,path);
        for(const [k,v] of security())h.set(k,v);
        return new Response(body,{status,headers:h});
      }catch(e){return error(e.status||500,e.status?e.message:'Synthetic preview unavailable.');}
    });
  }
}
