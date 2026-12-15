// Synthetic test harness. Not an entry point for Wrangler or any deployment.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const require=createRequire(import.meta.url);
const {Miniflare,convertV4MiniflareOptions}=require(process.env.EGYPT_MINIFLARE||'miniflare');
const {build}=require(process.env.EGYPT_ESBUILD||'esbuild');
export const origin='https://egypt-pilot.hr.arrowsolutions-eg.com';
export const issuer='https://fake-review-team.cloudflareaccess.com';
export const audience='e'.repeat(64);
export const subjects=['7335d417-61da-459d-899c-0a01c76a2f94','7335d417-61da-459d-899c-0a01c76a2f95'];
const root=fileURLToPath(new URL('.',import.meta.url));
const login={email:'demo@arrowhr.example',password:'ArrowHR-Demo!2026'};

export async function startFixture(){
  const {publicKey,privateKey}=await generateKeyPair('RS256');
  const key=await exportJWK(publicKey); key.kid='test-worker';
  const sign=(sub,opts={})=>new SignJWT({email:'fictional@example.test',type:opts.type||'app'})
     .setProtectedHeader({alg:'RS256',kid:key.kid})
     .setIssuer(opts.issuer||issuer).setAudience(opts.aud||audience).setSubject(sub)
     .setIssuedAt().setNotBefore('0s').setExpirationTime(opts.exp||'10m').sign(privateKey);
  const script=(await build({stdin:{contents:`
    import {createLocalJWKSet,jwtVerify} from 'jose';
    import {buildReviewWorker,EgyptReviewerState} from './worker.mjs';
    const keys=createLocalJWKSet({keys:[${JSON.stringify(key)}]});
    export default buildReviewWorker((token,s)=>jwtVerify(token,keys,{
      issuer:s.issuer,audience:s.audience,algorithms:['RS256'],
      requiredClaims:['iss','aud','exp','iat','nbf','sub'],maxTokenAge:'1h'
    }));
    export class EgyptReviewerStateFixture extends EgyptReviewerState {
      async fetch(request) {
        const p=new URL(request.url).pathname;
        if(p==='/__test-expire'){ this.state.kv.put('synthetic-expiry',Date.now()-1); return new Response(null,{status:204}); }
        if(p==='/__test-quota'){ this.state.kv.put('writes-this-hour',{hour:Math.floor(Date.now()/3600000),count:120});return new Response(null,{status:204}); }
        return super.fetch(request);
      }
    }
  `,resolveDir:root,sourcefile:'workerd-fixture-entry.mjs'}, bundle:true,format:'esm',target:'es2022',
    platform:'browser',external:['cloudflare:workers','node:*'],write:false})).outputFiles[0].text;
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'egypt-synthetic-workerd-test',modules:[{type:'ESModule',path:'preview.mjs',contents:script}],
    compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
    durableObjects:{EGYPT_REVIEWER_STATE:{className:'EgyptReviewerStateFixture',useSQLite:true}},
    bindings:{EGYPT_REVIEW_ISSUER:issuer,EGYPT_REVIEW_AUD:audience,EGYPT_REVIEW_SUBS:subjects.join(',')},
    serviceBindings:{REVIEW_ASSETS:async request=>{
      const path=new URL(request.url).pathname;
      if(!/^\/(?:portal[-a-z]*\.(?:css|js|html)|arrow-hr\.svg|assets\/[a-z0-9/_.-]+)$/.test(path))return new Response(null,{status:404});
      const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2',ttf:'font/ttf'};
      try{return new Response(request.method==='HEAD'?null:await readFile(new URL('../public'+path,import.meta.url)),
        {headers:{'Content-Type':mime[path.split('.').pop()]||'application/octet-stream'}});}
      catch{return new Response(null,{status:404});}
    }}
  }] }));
  await mf.ready;
  const token=async i=>typeof i==='number'?await sign(subjects[i]):sign(i);
  const client=async i=>{
    const signed=i===null?null:await token(i);
    const cookies=new Map();
    const cookie=()=>[...cookies.values()].join('; ');
    const call=async (path,options={})=>{
      const data=options.raw ?? (options.data?JSON.stringify(options.data):undefined);
      const h=new Headers(options.headers);
      if(options.token??signed)h.set('Cf-Access-Jwt-Assertion',options.token??signed);
      const outgoing=options.cookie??cookie();
      if(outgoing)h.set('Cookie',outgoing);
      if(data!==undefined){h.set('Content-Type','application/json'); h.set('Origin',options.requestOrigin||origin);}
      const r=await mf.dispatchFetch((options.origin||origin)+path,{method:options.method||(data===undefined?'GET':'POST'),body:data,headers:h,redirect:'manual'});
      for(const header of r.headers.getSetCookie()){
        const pair=header.split(';',1)[0], name=pair.split('=',1)[0];
        if(/(?:^|;)\s*Max-Age=0(?:;|$)/i.test(header))cookies.delete(name);
        else cookies.set(name,pair);
      }
      return r;
    };
    call.cookie=cookie;
    return call;
  };
  return {mf,login,client,token:sign,reviewerToken:token,dispose:()=>mf.dispose(),applyStateFixture:async(i,operation)=>{
    const namespace=await mf.getDurableObjectNamespace('EGYPT_REVIEWER_STATE');
    const id=createHash('sha256').update(audience+':'+subjects[i]).digest('hex');
    return namespace.get(namespace.idFromName(id)).fetch('https://127.0.0.1/__test-'+operation);
  }};
}
