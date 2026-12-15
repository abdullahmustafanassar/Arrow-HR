import {sha256} from './document-quarantine.mjs';

// The local preview only accepts fixed-size synthetic PDFs. Do not reuse this
// adapter for arbitrary files without bounded reads and immutable retention.
export function fixtureR2Store(bucket,{quarantined=false}={}){
 const prefix=(quarantined?'quarantine/':'')+'doc-fixtures/';
 function scoped(key){
  if(typeof key!=='string'||!key.startsWith(prefix)||
     !/^[a-zA-Z0-9_-]{1,100}\/[a-f0-9-]{36}\.pdf$/.test(key.slice(prefix.length)))
   throw Error('Invalid fixture storage key.');
  return key;
 }
 return {
  get(key){return bucket.get(scoped(key));},
  async put(key,bytes,metadata){
   scoped(key);
   const created=await bucket.put(key,bytes,{...metadata,onlyIf:new Headers({'If-None-Match':'*'})});
   if(created!==null)return;
   const old=await bucket.get(key);
   if(!old||old.size!==bytes.length||sha256(new Uint8Array(await old.arrayBuffer()))!==sha256(bytes))
    throw Error('Fixture object cannot be replaced.');
   // Repeating an identical write is a no-op, not an overwrite.
  },
  delete(key){return bucket.delete(scoped(key));}
 };
}
