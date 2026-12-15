import assert from 'node:assert/strict';
import test from 'node:test';
import { startFixture } from './workerd-fixture.mjs';

test('protected preview preserves review, succession, poll and case boundaries', async () => {
  const fixture = await startFixture();
  try {
    const [hr, manager, employee, separate] = await Promise.all([
      fixture.client(0), fixture.client(0), fixture.client(0), fixture.client(1),
    ]);
    const login = (client, user) => client('/api/login', { data: {
      ...fixture.login, email: user + '@arrowhr.example',
    } });
    for (const [client, user] of [[hr, 'demo'], [manager, 'manager'], [employee, 'employee'], [separate, 'demo']])
      assert.equal((await login(client, user)).status, 200);

    const action = (client, module, action, data) => client('/api/action', { data: { module, action, data } });
    const check = async (status, client, module, step, data) => {
      const result = await action(client, module, step, data);
      const json = await result.json();
      assert.equal(result.status, status, module + '/' + step + ': ' + JSON.stringify(json));
      return json;
    };
    const read = async client => {
      const result = await client('/api/state');
      assert.equal(result.status, 200);
      return (await result.json()).records;
    };
    const find = (records, module, name) => records[module].find(row => row.title === name);

    const title = 'Fictional Cairo performance check-in';
    await check(404, manager, 'performance', 'assign-review', { title, employeeId: 'E004', due: '2031-01-04' });
    const review = find((await check(200, manager, 'performance', 'assign-review', {
      title, employeeId: 'E003', due: '2031-01-04',
    })).records, 'performance', title);
    const reviewId = { id: review.id };
    await check(409, manager, 'performance', 'finalize-review', { ...reviewId, description: 'Too early' });
    await check(404, separate, 'performance', 'finalize-review', { ...reviewId, description: 'Denied' });
    await check(200, employee, 'performance', 'self-review', { ...reviewId, description: 'Fictional employee reflection' });
    await check(409, employee, 'performance', 'finalize-review', { ...reviewId, description: 'Denied' });
    await check(200, manager, 'performance', 'finalize-review', { ...reviewId, description: 'Fictional manager assessment' });
    assert.equal((await login(employee, 'employee')).status, 200);
    assert.equal(find(await read(employee), 'performance', title).data.managerAssessment, 'Fictional manager assessment');

    const role = 'Fictional Cairo succession role';
    const nomination = find((await check(200, hr, 'succession', 'nominate', {
      title: role, employeeId: 'E003', description: 'Fictional development plan',
    })).records, 'succession', role);
    const nominationId = { id: nomination.id };
    await check(403, manager, 'succession', 'mark-ready', nominationId);
    await check(409, hr, 'succession', 'mark-ready', nominationId);
    for (const step of ['start-development', 'mark-ready', 'close-nomination'])
      await check(200, hr, 'succession', step, nominationId);
    for (const client of [manager, employee, separate])
      assert.equal(find(await read(client), 'succession', role), undefined);

    const pollTitle = 'Fictional Cairo orientation poll';
    const poll = find((await check(200, hr, 'engagement', 'open-poll', {
      title: pollTitle, description: 'Was orientation helpful?',
    })).records, 'engagement', pollTitle);
    await check(200, employee, 'engagement', 'answer-poll', { pollId: poll.id, choice: 'yes' });
    await check(409, employee, 'engagement', 'answer-poll', { pollId: poll.id, choice: 'no' });
    assert.ok(!(await read(manager)).engagement.some(row => row.data.kind === 'answer' && row.data.pollId === poll.id));
    assert.equal(find(await read(separate), 'engagement', pollTitle), undefined);
    await check(200, hr, 'engagement', 'close-poll', { id: poll.id });
    await check(409, manager, 'engagement', 'answer-poll', { pollId: poll.id, choice: 'no' });

    const caseTitle = 'Fictional private Cairo policy question';
    const personal = find((await check(200, employee, 'relations', 'open-case', {
      title: caseTitle, category: 'policy', description: 'Fictional details only',
    })).records, 'relations', caseTitle);
    const caseId = { id: personal.id };
    await check(409, hr, 'relations', 'resolve-case', caseId);
    assert.equal(find(await read(manager), 'relations', caseTitle), undefined);
    assert.equal(find(await read(separate), 'relations', caseTitle), undefined);
    await check(404, separate, 'relations', 'review-case', caseId);
    await check(200, hr, 'relations', 'review-case', caseId);
    await check(200, hr, 'relations', 'resolve-case', caseId);
    assert.equal(find(await read(employee), 'relations', caseTitle).status, 'resolved');

    const audit = (await read(hr)).audit;
    for (const area of ['performance', 'succession', 'engagement', 'relations'])
      assert.ok(audit.some(row => row.status === area), area + ' audit');
  } finally {
    await fixture.dispose();
  }
});
