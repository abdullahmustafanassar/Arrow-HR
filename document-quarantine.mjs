import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';

export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const timeoutMs=5000, maxSignatureAgeMs=48*60*60*1000;

// Staging contract only. No scanner transport, real-file route, or production binding.
export function makeQuarantine({pending,approved,scan,clock=Date.now}){
 if(!pending||!approved||pending===approved||typeof scan!=='function')throw Error('Separate staging stores and a scanner are required.');
 const generic=()=>Error('Staged document could not be cleared.');
 const matches=(body,n,h)=>body.length===n&&sha256(body)===h;
 const read=async(store,key,n,h)=>{
  const object=await store.get(key);
  if(!object||object.size!==n)throw generic();
  const b=Buffer.from(await object.arrayBuffer());
  if(!matches(b,n,h))throw generic();
  return b;
 };
 return {async clear({key,data,httpMetadata,recheck}){
  const n=data.length, h=sha256(data);
  const qkey='quarantine/'+key;
  // Never pass local identifiers or sensitive metadata to the adapter.
  await pending.put(qkey,data,{httpMetadata});
  const original=await read(pending,qkey,n,h);
  const abort=new AbortController();let timer;
  let result;
  try{
   result=await Promise.race([
    Promise.resolve().then(()=>scan(Buffer.from(original),{sha256:h,signal:abort.signal})),
    new Promise((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(generic());},timeoutMs);})
   ]);
  }finally{clearTimeout(timer);}
  const refreshed=result?.signaturesUpdatedAtMs, t=clock();
  if(result?.verdict!=='clean'||result?.sha256!==h||
     !Number.isSafeInteger(refreshed)||refreshed>t||t-refreshed>maxSignatureAgeMs)throw generic();
  // Verify the object still matches the scan, then promote only the verified snapshot.
  const verified=await read(pending,qkey,n,h);
  recheck();
  await approved.put(key,verified,{httpMetadata});
  await read(approved,key,n,h);
  await pending.delete(qkey);
  // The caller must recheck again and commit the ready row without awaiting anything.
 }};
}
