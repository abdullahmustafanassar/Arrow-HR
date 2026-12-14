import pg from 'pg';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const scripts=['schema.sql','lifecycle.sql','talent.sql'];

export function databaseOptions(value,{loopback=false,ca}={}){
 if(!value)throw Error('A database URL is required.');
 let url;
 try{url=new URL(value);}catch{throw Error('Invalid PostgreSQL database URL.');}
 if(!['postgres:','postgresql:'].includes(url.protocol)||!url.hostname||!url.username||url.pathname.length<2||url.search||url.hash)
  throw Error('Use a PostgreSQL URL with explicit role and database, without query options.');
 if(loopback&&!['127.0.0.1','[::1]','localhost'].includes(url.hostname))throw Error('Plaintext is allowed only on loopback.');
 return {connectionString:value,ssl:loopback?false:{rejectUnauthorized:true,...(ca?{ca}:{})},connectionTimeoutMillis:5000};
}

export async function migrate(options,dbname){
 if(!/^arrow_hr_enterprise(?:_[a-z0-9]{1,28})?$/.test(dbname??''))
  throw Error('Use a dedicated Arrow HR enterprise database name.');
 const client=new pg.Client(options);await client.connect();
 try{
  const {rows:[target]}=await client.query('select current_database() name');
  if(target.name!==dbname)throw Error('The connected database does not match the intended target.');
  await client.query('BEGIN');
  try{
   await client.query("SET LOCAL lock_timeout='5s'");
   await client.query("SET LOCAL statement_timeout='30s'");
   await client.query('select pg_advisory_xact_lock(43120264)');
   const {rows:[state]}=await client.query("select to_regclass('public.arrow_hr_migrations') as ledger");
   if(!state.ledger){
    const {rows:[occupied]}=await client.query(`select exists (
     select 1 from pg_tables where schemaname='public'
    ) as present`);
    if(occupied.present)throw Error('Refusing to initialize a database that already contains public tables.');
    await client.query('create table public.arrow_hr_migrations (name text primary key, sha256 text not null, applied timestamptz not null default now())');
    await client.query('revoke all on public.arrow_hr_migrations from PUBLIC');
   }
   const {rows}=await client.query('select name,sha256 from public.arrow_hr_migrations');
   const known=new Map(rows.map(row=>[row.name,row.sha256]));
   if([...known.keys()].some(name=>!scripts.includes(name)))throw Error('Database migration history is newer or unrecognized.');
   const applied=[];
   let gap=false;
   for(const name of scripts){
    const source=await readFile(new URL(name,import.meta.url),'utf8');
    const hash=createHash('sha256').update(source).digest('hex');
    if(known.has(name)){
     if(gap||known.get(name)!==hash)throw Error('Migration sequence or checksum does not match the recorded database.');
     continue;
    }
    gap=true;
    const body=/^BEGIN;\s*([\s\S]+?)\s*COMMIT;\s*$/.exec(source)?.[1];
    if(!body)throw Error('Unexpected migration boundaries.');
    await client.query(body);
    await client.query('insert into public.arrow_hr_migrations(name,sha256) values($1,$2)',[name,hash]);
    applied.push(name);
   }
   await client.query('COMMIT');
   return applied;
  }catch(e){await client.query('ROLLBACK');throw e;}
 }finally{await client.end();}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  const dbname=process.env.ARROW_HR_DATABASE_NAME;
  const options=databaseOptions(process.env.ARROW_HR_MIGRATION_URL,{ca:process.env.ARROW_HR_DB_CA});
  const applied=await migrate(options,dbname);
  console.log(applied.length?'Applied: '+applied.join(', '):'Schema already current.');
 }catch(e){
  // Don't echo URLs, connect options, or raw database errors to deployment logs.
  console.error('Arrow HR migration stopped. Verify the dedicated database, role grants, TLS, and schema history. '+(e.code?'Database code: '+e.code:''));
  process.exitCode=1;
 }
}
