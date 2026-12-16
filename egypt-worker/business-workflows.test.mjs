import assert from 'node:assert/strict';
import test from 'node:test';
import { startFixture } from './workerd-fixture.mjs';

test('protected preview runs recruitment, HR onboarding decisions, and benefit enrollment using isolated synthetic records', async () => {
  const fixture = await startFixture();
  try {
    const [hr, manager, employee, secondReviewer] = await Promise.all([
      fixture.client(0), fixture.client(0), fixture.client(0), fixture.client(1),
    ]);
    for (const [client, username] of [[hr, 'demo'], [manager, 'manager'], [employee, 'employee'], [secondReviewer, 'demo']])
      assert.equal((await client('/api/login', { data: { ...fixture.login, email: username + '@arrowhr.example' } })).status, 200);
    const play = (client, module, action, data) => client('/api/action', { data: { module, action, data } });
    const body = async response => {
      const parsed = await response.json();
      assert.equal(response.status, 200, JSON.stringify(parsed));
      return parsed;
    };
    const state = async client => body(await client('/api/state'));
    const readWorkflow = async client => body(await client('/api/workflow-tasks?kind=onboarding'));
    const ok = async (...args) => body(await play(...args));
    const flags = {
      hireOnboarding: true, leavePayrollReview: false,
      expensePayrollReview: false, attendancePayrollReview: false,
    };
    const settings = await ok(hr, 'workflow', 'preview-settings', flags);
    await ok(hr, 'workflow', 'apply-settings', { ...flags, token: settings.token, confirm: true });
    const vacancy = 'Fictional Cairo requisition';
    const role = (await ok(hr, 'recruiting', 'open-role', { title: vacancy, department: 'Operations' }))
      .records.recruiting.find(row => row.title === vacancy);
    const person = 'Fictional applicant for isolated review';
    const applicant = { title: person, email: 'applicant@example.test', requisitionId: role.id };
    assert.equal((await play(employee, 'recruiting', 'add-candidate', applicant)).status, 403);
    const candidate = (await ok(hr, 'recruiting', 'add-candidate', applicant))
      .records.recruiting.find(row => row.title === person);
    assert.equal((await play(hr, 'recruiting', 'hire', { id: candidate.id })).status, 409);
    assert.equal((await play(secondReviewer, 'recruiting', 'screen', { id: candidate.id })).status, 404);
    for (const action of ['screen', 'interview', 'offer']) await ok(hr, 'recruiting', action, { id: candidate.id });
    const hired = await ok(hr, 'recruiting', 'hire', { id: candidate.id });
    assert.equal(hired.records.recruiting.find(row => row.id === candidate.id).status, 'hired');
    const tasks = (await readWorkflow(hr)).items.filter(task => task.sourceId === candidate.id);
    assert.equal(tasks.length, 1);
    const linked = hired.records.lifecycle.find(row => row.id === tasks[0].linkedRecordId);
    assert.equal(linked.data.workflowTaskId, tasks[0].id);
    assert.ok(!JSON.stringify(linked).includes(person));
    assert.equal((await play(hr, 'recruiting', 'hire', { id: candidate.id })).status, 409);
    assert.equal((await readWorkflow(hr)).items.filter(task => task.sourceId === candidate.id).length, 1);
    assert.deepEqual((await readWorkflow(secondReviewer)).items, []);

    const [task] = tasks;
    assert.equal(task.state, 'open');
    assert.equal(task.assignedUserId, null);
    const payrollBefore = (await state(hr)).records.payroll;
    const peopleBefore = (await state(hr)).records.employees.map(row => row.id).sort();
    assert.deepEqual((await readWorkflow(manager)).items, []);
    assert.equal((await employee('/api/workflow-tasks?kind=onboarding')).status, 403);
    assert.equal((await play(employee, 'workflow', 'complete', { id: task.id })).status, 403);
    assert.equal((await play(manager, 'workflow', 'start', { id: task.id })).status, 404);
    assert.equal((await play(secondReviewer, 'workflow', 'assign', { id: task.id, userId: 'demo-admin' })).status, 404);
    assert.equal((await play(hr, 'workflow', 'assign', { id: task.id, userId: 'demo-manager' })).status, 409);
    assert.equal((await play(hr, 'workflow', 'complete', { id: task.id })).status, 409);
    await ok(hr, 'workflow', 'assign', { id: task.id, userId: 'demo-admin' });
    await ok(hr, 'workflow', 'start', { id: task.id });
    assert.equal((await play(hr, 'workflow', 'complete', { id: task.id })).status, 409);
    await ok(hr, 'workflow', 'mark-ready', { id: task.id });
    await ok(hr, 'workflow', 'complete', { id: task.id });
    assert.equal((await play(hr, 'workflow', 'complete', { id: task.id })).status, 409);

    // Fresh session confirms that the workflow decision and timestamps persist in SQLite.
    const returningHR = await fixture.client(0);
    await body(await returningHR('/api/login', { data: fixture.login }));
    const completed = (await body(await returningHR('/api/workflow-tasks?kind=onboarding&state=completed'))).items;
    assert.equal(completed.length, 1);
    assert.equal(completed[0].id, task.id);
    assert.equal(completed[0].state, 'completed');
    assert.equal(completed[0].assignedUserId, 'demo-admin');
    const times = ['startedAt','readyAt','completedAt'].map(field => Date.parse(completed[0][field]));
    assert.ok(times.every(Number.isFinite) && times[0] <= times[1] && times[1] <= times[2]);
    const persisted = (await state(returningHR)).records;
    assert.deepEqual(persisted.audit.filter(row => row.status === 'workflow' && row.data.target === task.id)
      .map(row => row.title).sort(), ['assign','complete','create:onboarding','mark-ready','start']);
    assert.equal(persisted.lifecycle.find(row => row.id === linked.id).status, 'planned');
    assert.deepEqual(persisted.payroll, payrollBefore);
    assert.deepEqual(persisted.employees.map(row => row.id).sort(), peopleBefore);
    assert.deepEqual((await readWorkflow(secondReviewer)).items, []);


    const title = 'Fictional Cairo wellness benefit';
    const plan = (await ok(returningHR, 'benefits', 'open-plan', {
      title, description: 'Fictional enrollment policy', start: '2020-01-01', end: '2098-12-31',
    })).records.benefits.find(row => row.title === title);
    const request = (await ok(employee, 'benefits', 'request-benefit', { planId: plan.id }))
      .records.benefits.find(row => row.data.planId === plan.id);
    assert.equal(request.status, 'requested');
    assert.equal((await play(employee, 'benefits', 'request-benefit', { planId: plan.id })).status, 409);
    assert.equal((await play(employee, 'benefits', 'enroll', { id: request.id })).status, 409);
    assert.ok(!(await state(manager)).records.benefits.some(row => row.id === request.id));
    assert.equal((await play(secondReviewer, 'benefits', 'enroll', { id: request.id })).status, 404);
    await ok(returningHR, 'benefits', 'enroll', { id: request.id });
    assert.equal((await state(employee)).records.benefits.find(row => row.id === request.id).status, 'enrolled');
    await ok(returningHR, 'benefits', 'close-plan', { id: plan.id });
    assert.equal((await play(manager, 'benefits', 'request-benefit', { planId: plan.id })).status, 409);
  } finally {
    await fixture.dispose();
  }
});
