import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
export async function createPreview({large=false}={}){
 const db=new PGlite();
 await db.exec(await readFile(new URL('schema.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('fixtures.sql',import.meta.url),'utf8'));
 if(large)await db.exec(`insert into person(tenant,id,entity,manager,name,title)
 select 'atlas','staff-'||lpad(n::text,5,'0'),case when n%2=0 then 'eg' else 'ae' end,
 case when n%2=0 then 'mgr' else 'uae' end,'Synthetic Staff '||n,'Analyst'
 from generate_series(1,10000) n`);
 return {transaction:work=>db.transaction(async tx=>{
  await tx.exec('SET LOCAL ROLE arrow_app');
  return work(tx);
 }),close:()=>db.close()};
}
