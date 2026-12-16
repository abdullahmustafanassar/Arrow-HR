import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {analyticsSchema,workforceAnalytics} from '../workforce-analytics.mjs';
test('analytics totals all scoped rows and only returns bounded daily values and CSV',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE records(tenant,module,status,data);'+analyticsSchema);
  const insert=db.prepare('INSERT INTO records VALUES (?,?,?,?)'), day='2026-12-16';
  db.exec('BEGIN');
  for(let i=0;i<3500;i++)insert.run('mine','attendance','complete',JSON.stringify({date:day,workedMinutes:32,employee:'never-export'}));
  for(const [tenant,module,status,data] of [
   ['mine','attendance','checked-in',{date:day}],['mine','attendance','exception-approved',{date:day}],
   ['outside','attendance','complete',{date:day,workedMinutes:200}],
   ['mine','leave','approved',{start:day}],['mine','leave','pending',{start:day}],
   ['outside','leave','approved',{start:day}],['mine','employees','active',{}],['outside','employees','active',{}],
   ['mine','employees','archived',{}]
  ])insert.run(tenant,module,status,JSON.stringify(data));
  db.exec('COMMIT');
  const report=(overrides={})=>workforceAnalytics({u:{tenant:'mine',role:'admin'},query:new URLSearchParams({start:day,end:'2026-12-17'}),dt:v=>v,today:day,
   all:(s,...a)=>db.prepare(s).all(...a),one:(s,...a)=>db.prepare(s).get(...a),fail:(m,status=400)=>{throw Object.assign(new Error(m),{status});},...overrides});
  assert.deepEqual(report(),{start:day,end:'2026-12-17',activeHeadcount:1,days:[
   {date:day,checkIns:3501,completed:3500,workedMinutes:112000,approvedLeaveStarts:1},
   {date:'2026-12-17',checkIns:0,completed:0,workedMinutes:0,approvedLeaveStarts:0}]});
  assert.throws(()=>report({u:null}),{status:401});
  for(const role of ['manager','employee'])assert.throws(()=>report({u:{role,tenant:'mine'}}),{status:403});
  assert.throws(()=>report({query:new URLSearchParams({start:'2026-11-01',end:day})}),{status:400});
  assert.throws(()=>report({query:new URLSearchParams({start:day,end:'2026-12-14'})}),{status:400});
  assert.equal(report({query:new URLSearchParams({start:day,end:day,format:'csv'})}).csv,
   'date,checkIns,completed,workedMinutes,approvedLeaveStarts\r\n2026-12-16,3501,3500,112000,1');
 }finally{db.close();}
});
