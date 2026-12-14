import {records} from './records.mjs';
import {talentView,assignReview,talentAction,talentHistory} from './talent.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createPreview} from './preview-db.mjs';
import {journeys,createJourney,completeTask} from './lifecycle.mjs';
import {view,submit,decide,history} from './service.mjs';

const demoActors={emp:{tenant:'atlas',id:'emp'},mgr:{tenant:'atlas',id:'mgr'},hr:{tenant:'atlas',id:'hr'},gulf:{tenant:'atlas',id:'uae'},cedar:{tenant:'cedar',id:'hr'}};
export function handler(db,origin,{hosted=false}={}){
 const files={'/':['index.html','text/html'],'/talent-ui.mjs':['talent-ui.mjs','text/javascript'],'/records-ui.mjs':['records-ui.mjs','text/javascript'],'/app.mjs':['app.mjs','text/javascript'],'/style.css':['style.css','text/css'],'/arrow-hr.svg':['arrow-hr.svg','image/svg+xml']};
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
  const json=(status,payload)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(payload))};
  try {
   const local=origin();
   if(req.headers.host!==new URL(local).host||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==local))
      return json(403,{error:'Local preview only.'});
   const url=new URL(req.url,local);
   if(hosted){const target=url.searchParams.get('arrowPath');url.searchParams.delete('arrowPath');if(target!==null)url.pathname='/'+target;}
   if(req.method==='GET'&&Object.hasOwn(files,url.pathname)){
    const [file,type]=files[url.pathname];res.writeHead(200,{'Content-Type':type});return res.end(await readFile(new URL(file,import.meta.url)));
   }
   const key=String(req.headers['x-arrow-demo-role']||'');
   const actor=Object.hasOwn(demoActors,key)?demoActors[key]:null;
   if(!actor)return json(401,{error:'Choose a demo role.'});
   const item=url.pathname.match(/^\/api\/leave\/([a-f0-9-]+)$/);
   const journey=url.pathname.match(/^\/api\/lifecycle\/([a-f0-9-]+)\/([a-z-]+)$/);
   const profile=url.pathname.match(/^\/api\/profiles\/([a-z0-9-]+)$/);
   const review=url.pathname.match(/^\/api\/talent\/([a-f0-9-]+)$/);
   if(req.method==='GET'){
    if(profile)return json(200,await records(db,actor,profile[1]));
    if(review)return json(200,await talentHistory(db,actor,review[1]));
    if(url.pathname==='/api/talent')return json(200,await talentView(db,actor,Object.fromEntries(url.searchParams)));
    if(url.pathname==='/api/lifecycle')return json(200,await journeys(db,actor));
    if(url.pathname==='/api/workspace')return json(200,await view(db,actor,Object.fromEntries(url.searchParams)));
    if(item)return json(200,await history(db,actor,item[1]));
   }
   if(req.method==='POST'&&(profile||review||url.pathname==='/api/talent'||item||journey||url.pathname==='/api/leave'||url.pathname==='/api/lifecycle')){
    if(req.headers['content-type']!=='application/json')return json(415,{error:'Expected JSON.'});
    let len=0;const parts=[];
    for await(const b of req){len+=b.length;if(len>4096)return json(413,{error:'Request too large.'});parts.push(b);}
    let body;
    try {body=JSON.parse(Buffer.concat(parts));}catch{return json(400,{error:'Invalid JSON.'});}
    if(!body||typeof body!=='object'||Array.isArray(body))return json(400,{error:'Expected an object.'});
    if(profile)return json(200,await records(db,actor,profile[1],body));
    if(review)return json(200,await talentAction(db,actor,review[1],body));
    if(url.pathname==='/api/talent')return json(201,await assignReview(db,actor,body));
    if(journey)return json(200,await completeTask(db,actor,journey[1],journey[2]));
    if(url.pathname==='/api/lifecycle')return json(201,await createJourney(db,actor,body));
    return item?json(200,await decide(db,actor,item[1],body)):json(201,await submit(db,actor,body));
   }
   return json(404,{error:'Not found.'});
  }catch(e){if(!e.status)console.error(e);if(!res.headersSent)json(e.status||500,{error:e.status?e.message:'Unable to process request.'});else res.end();}
 };
}
export async function start(port=0,{dataDir}={}){
 const db=await createPreview({large:true,dataDir});
 const server=createServer(handler(db,()=> 'http://127.0.0.1:'+server.address().port));
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
 return {url:'http://127.0.0.1:'+server.address().port, close:async()=>{await new Promise((ok,bad)=>server.close(e=>e?bad(e):ok()));await db.close();}};
}
if(process.argv[1]&&new URL('file://'+process.argv[1]).href===import.meta.url){
 const app=await start(Number(process.env.PORT??3100),{dataDir:process.env.ARROW_HR_PREVIEW_DB});console.log('Arrow HR synthetic preview:',app.url);
}
