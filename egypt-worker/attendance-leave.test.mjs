import assert from 'node:assert/strict';
import test from 'node:test';
import { startFixture } from './workerd-fixture.mjs';

test('Egypt preview serves a Cairo attendance and leave workflow with synthetic data', async () => {
  const fixture = await startFixture();
  try {
    const hr = await fixture.client(0), manager = await fixture.client(0);
    const employee = await fixture.client(0), otherReviewer = await fixture.client(1);
    for (const [client, name] of [[hr,'demo'],[manager,'manager'],[employee,'employee'],[otherReviewer,'demo']])
      assert.equal((await client('/api/login', {data:{...fixture.login,email:name+'@arrowhr.example'}})).status,200);
    async function status(response, expected=200) {
      const r=await response, data=await r.json();
      assert.equal(r.status,expected,JSON.stringify(data)); return data;
    }
    const action=(client,module,action,data={})=>client('/api/action',{data:{module,action,data}});
    const records=async (client,path)=> (await status(client(path))).items;
    const cairoOffice={lat:30.101,lng:31.325,accuracy:5};
    await status(action(hr,'settings','update',{deviceRequired:true,attendanceMode:'onsite',
      siteLat:cairoOffice.lat,siteLng:cairoOffice.lng,radiusMeters:200,workweek:[0,1,2,3,4]}));
    await status(action(employee,'attendance','enroll',{label:'Fictional Cairo browser'}));
    const {records:{devices}}=await status(hr('/api/state'));
    const id=devices.find(row=>row.title==='Fictional Cairo browser').id;
    await status(action(hr,'attendance','approve-device',{id}));
    const checkedIn=await status(action(employee,'attendance','check-in',cairoOffice));
    const punch=checkedIn.records.attendance.find(row=>row.status==='checked-in');
    assert.equal(punch.data.date,new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',
      year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(punch.data.checkIn)));
    await status(action(employee,'attendance','check-out',cairoOffice));
    const path='/api/attendance-register?status=complete';
    assert.equal((await records(manager,path)).find(row=>row.id===punch.id).data.checkoutVerification,'site-verified');
    assert.equal((await records(employee,path)).find(row=>row.id===punch.id).own,true);
    assert.equal((await records(otherReviewer,path)).some(row=>row.id===punch.id),false);
    await status(action(hr,'attendance','revoke-device',{id}));

    // A Sunday through Thursday in fictional sample data, not a statutory rule.
    const leaveTitle='Fictional Cairo annual leave';
    const made=await status(action(employee,'leave','request',{
      title:leaveTitle,start:'2040-01-01',end:'2040-01-05',type:'Annual leave',
    }));
    const leave=made.records.leave.find(row=>row.title===leaveTitle);
    assert.equal(leave.data.days,5);
    const leavePath='/api/leave-register?q=Fictional+Cairo+annual+leave';
    assert.equal((await records(manager,leavePath))[0].status,'pending');
    await status(action(manager,'leave','approve',{id:leave.id}));
    assert.equal((await records(employee,leavePath))[0].status,'approved');
    assert.deepEqual(await records(otherReviewer,leavePath),[]);
    assert.ok((await status(hr('/api/state'))).records.payroll.length>0);
    for (const client of [manager,employee])
      assert.deepEqual((await status(client('/api/state'))).records.payroll,[]);
  } finally { await fixture.dispose(); }
});
