import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cairoInstant} from '../shift-schedule.mjs';
const fail=(message,status)=>{throw Object.assign(new Error(message),{status});};
test('Cairo round trip rejects nonexistent and ambiguous clock-change times',()=>{
 assert.equal(new Date(cairoInstant('2027-01-18','09:00',fail)).toISOString(),'2027-01-18T07:00:00.000Z');
 assert.equal(new Date(cairoInstant('2027-07-18','09:00',fail)).toISOString(),'2027-07-18T06:00:00.000Z');
 assert.throws(()=>cairoInstant('2026-04-24','00:30',fail),{status:422});
 assert.throws(()=>cairoInstant('2026-10-29','23:30',fail),{status:422});
 assert.throws(()=>cairoInstant('2027-01-18','9:00',fail),/valid Cairo time/);
});
