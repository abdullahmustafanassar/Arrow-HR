import {handler} from '../preview.mjs';
import {createPreview} from '../preview-db.mjs';
let db;
export default async(req,res)=>{
 const hosts=[process.env.VERCEL_URL,process.env.VERCEL_BRANCH_URL].filter(Boolean),host=req.headers.host;
 if(process.env.VERCEL!=='1'||!hosts.includes(host)||!host.startsWith('arrow-hr-enterprise-preview-')){
  res.writeHead(404,{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});return res.end('Preview not found');
 }
 try{
  db??=createPreview({large:true}).catch(err=>{db=null;throw err});
  return await handler(await db,()=> 'https://'+host,{hosted:true})(req,res);
 }catch{
  res.writeHead(503,{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});res.end('Preview temporarily unavailable');
 }
};
