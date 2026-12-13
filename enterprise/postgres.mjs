import pg from 'pg';

// connectionString is for a dedicated non-owner LOGIN with arrow_app privileges.
// Keep DB credentials server-side and configure verified TLS in deployed staging.
export function connectPostgres(options){
 const pool=new pg.Pool({...options,max:options.max??10});
 const transaction=async work=>{
  const c=await pool.connect();
  let discard;
  try {
   await c.query('BEGIN');
   await c.query('SET LOCAL ROLE arrow_app');
   await c.query("SET LOCAL statement_timeout = '5s'");
   await c.query("SET LOCAL lock_timeout = '3s'");
   const result=await work(c);
   await c.query('COMMIT');
   return result;
  }catch(e){
   try{await c.query('ROLLBACK')}catch(rollbackError){discard=rollbackError;}
   throw e;
  }finally{c.release(discard);}
 };
 return {transaction,close:()=>pool.end()};
}
