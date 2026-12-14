import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
export async function createPreview({large=false,dataDir}={}){
 const db=new PGlite(dataDir);
 await db.transaction(async tx=>{
  if(!(await tx.query("select to_regclass('public.tenant') as table_name")).rows[0].table_name){
   await tx.exec((await readFile(new URL('schema.sql',import.meta.url),'utf8')).replace(/^BEGIN;|COMMIT;\s*$/g,''));
   await tx.exec(await readFile(new URL('fixtures.sql',import.meta.url),'utf8'));
  }
  if(!(await tx.query("select to_regclass('public.lifecycle') as table_name")).rows[0].table_name){
   await tx.exec((await readFile(new URL('lifecycle.sql',import.meta.url),'utf8')).replace(/^BEGIN;|COMMIT;\s*$/g,''));
  }
  if(!(await tx.query("select to_regclass('public.talent_review') as table_name")).rows[0].table_name){
   await tx.exec((await readFile(new URL('talent.sql',import.meta.url),'utf8')).replace(/^BEGIN;|COMMIT;\s*$/g,''));
  }
  if(!(await tx.query("select to_regclass('public.work_profile') as table_name")).rows[0].table_name){
   await tx.exec((await readFile(new URL('records.sql',import.meta.url),'utf8')).replace(/^BEGIN;|COMMIT;\s*$/g,''));
  }
 });
 if(large)await db.exec(`insert into person(tenant,id,entity,manager,name,title)
 select 'atlas','staff-'||lpad(n::text,5,'0'),case when n%2=0 then 'eg' else 'ae' end,
 case when n%2=0 then 'mgr' else 'uae' end,'Synthetic Staff '||n,'Analyst'
 from generate_series(1,10000) n on conflict (tenant,id) do nothing`);
 return {transaction:work=>db.transaction(async tx=>{
  await tx.exec('SET LOCAL ROLE arrow_app');
  return work(tx);
 }),close:()=>db.close()};
}
