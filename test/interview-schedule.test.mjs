import assert from 'node:assert/strict';
import {test} from 'node:test';
import {interviewInstant} from '../workflows.mjs';
const fail=(msg,status)=>{throw Object.assign(Error(msg),{status});};
test('interview timezone conversion rejects clock-change gaps and repetitions',()=>{
 assert.equal(interviewInstant('2026-12-22','10:30','Africa/Cairo',fail),Date.parse('2026-12-22T08:30Z'));
 assert.equal(interviewInstant('2026-12-22','10:30','Asia/Kathmandu',fail),Date.parse('2026-12-22T04:45Z'));
 assert.throws(()=>interviewInstant('2026-03-29','01:30','Europe/London',fail),/clock change/);
 assert.throws(()=>interviewInstant('2026-10-25','01:30','Europe/London',fail),/clock change/);
 assert.throws(()=>interviewInstant('2026-12-22','24:00','Africa/Cairo',fail),/valid interview time/);
 assert.throws(()=>interviewInstant('2026-12-22','10:30','+02:00',fail),/time zone/);
});
