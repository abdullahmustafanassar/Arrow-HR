import {memoryDocumentBucket} from './employee-documents.mjs';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {createCore} from './core.mjs';
import {makeDemoIntake} from './demo-intake.mjs';
import {mkdirSync,readFileSync,statSync} from 'node:fs';
import {dirname,extname,resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const BASE=dirname(fileURLToPath(import.meta.url)),PUB=join(BASE,'public');
const DEMO=process.env.ARROW_HR_DEMO==='1',DB=process.env.ARROW_HR_DB||join(BASE,'.data','arrow-hr.sqlite');
if(DB!==':memory:')mkdirSync(dirname(DB),{recursive:true,mode:0o700});
const db=new DatabaseSync(DB);
db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;');
function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
const bind=process.env.ARROW_HR_BIND||'127.0.0.1';
const switchFixture=process.env.ARROW_HR_WORKSPACE_SWITCH_FIXTURE==='1',fixtureDocs=process.env.ARROW_HR_DOCUMENTS_FIXTURE==='1';
const docsMimeFixture=process.env.ARROW_HR_DOCUMENTS_MIME_FIXTURE==='1';
if(docsMimeFixture&&!fixtureDocs)throw new Error('The MIME check is only available in the local document fixture.');
if((switchFixture||fixtureDocs)&&(!DEMO||DB!==':memory:'||!['127.0.0.1','::1'].includes(bind)||process.env.ARROW_HR_ORIGIN))throw new Error('Preview features require a loopback-only, in-memory demo.');
const {api,json,fail,expectedOrigin}=createCore({db,transaction,DEMO,switchFixture,originOverride:process.env.ARROW_HR_ORIGIN,
 documentsMimeFixture:docsMimeFixture,documentsBucket:fixtureDocs?memoryDocumentBucket():null,documentsAllowed:req=>fixtureDocs&&['127.0.0.1','localhost','[::1]'].includes(new URL(expectedOrigin(req)).hostname)});
const demoLocation=process.env.ARROW_HR_DEMO_DB||':memory:';
if(demoLocation!==':memory:')mkdirSync(dirname(demoLocation),{recursive:true,mode:0o700});
const demoDb=new DatabaseSync(demoLocation);
const intake=makeDemoIntake({db:demoDb,token:process.env.HR_DEMO_REVIEW_TOKEN,transaction(fn){
 demoDb.exec('BEGIN IMMEDIATE');
 try{const value=fn();demoDb.exec('COMMIT');return value;}
 catch(error){demoDb.exec('ROLLBACK');throw error;}
}});
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8','.xml':'application/xml'};
export const server=createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Permissions-Policy','geolocation=(self),camera=(),microphone=()');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
 try{
  const url=new URL(req.url,expectedOrigin(req)),path=decodeURIComponent(url.pathname);
  if(path==='/api/demo-request'||path.startsWith('/api/demo-requests')){
   const headers=new Headers(req.headers);
   headers.delete('cf-connecting-ip');
   const options={method:req.method,headers};
   if(!['GET','HEAD'].includes(req.method)){options.body=Readable.toWeb(req);options.duplex='half';}
   if(req.socket.remoteAddress)headers.set('CF-Connecting-IP',req.socket.remoteAddress);
   const response=await intake.fetch(new Request(url,options));
   res.writeHead(response.status,Object.fromEntries(response.headers));
   return res.end(Buffer.from(await response.arrayBuffer()));
  }
  if(path.startsWith('/api/'))return await api(req,res,path);
  if(!['GET','HEAD'].includes(req.method))fail('Method not allowed.',405);
  if(path==='/portal'||path==='/portal/ar'||path==='/ar'){res.writeHead(308,{Location:path+'/'+url.search});return res.end();}
  const portal=path.startsWith('/portal/');
  if(portal||path==='/demo-inbox.html')res.setHeader('X-Robots-Tag','noindex, nofollow');
  const rel=portal?'portal.html':path==='/'?'index.html':path==='/ar/'?'ar.html':path.replace(/^\/+/,''),file=resolve(PUB,rel);
  if(!file.startsWith(PUB+sep)||!mime[extname(file)]||rel.split('/').some(x=>x.startsWith('.')))fail('Not found.',404);
  let actual=file;
  if(path==='/ar/'&&!statSync(file,{throwIfNoEntry:false})?.isFile())actual=join(PUB,'index.html');
  if(!statSync(actual,{throwIfNoEntry:false})?.isFile())fail('Not found.',404);
  const content=readFileSync(actual);
  res.writeHead(200,{'Content-Type':mime[extname(actual)],'Cache-Control':portal?'no-store':'no-cache','Content-Length':content.length});
  return res.end(req.method==='HEAD'?undefined:content);
 }catch(e){
  if(!e.status)console.error(e.code||e.name,e.message);
  if(res.headersSent)return res.end();
  return json(res,e.status||500,{error:e.status?e.message:'Unable to process the request.'});
 }
});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))server.listen(Number(process.env.PORT||3000),bind,()=>console.log('Arrow HR pilot listening on '+server.address().port));
