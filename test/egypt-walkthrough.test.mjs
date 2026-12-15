import assert from 'node:assert/strict';
import test from 'node:test';

process.env.ARROW_HR_DB = ':memory:';
process.env.ARROW_HR_DEMO = '1';
const { server } = await import('../server.mjs');

test('the Egypt walkthrough preserves course, event and dashboard scope across roles and tenants', async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const client = () => {
    let cookie = '';
    return async (path, payload) => {
      const response = await fetch(base + path, {
        method: payload ? 'POST' : 'GET',
        headers: { cookie, ...(payload ? { origin: base, 'content-type': 'application/json' } : {}) },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      cookie = response.headers.getSetCookie()[0]?.split(';')[0] || cookie;
      return [response.status, await response.json()];
    };
  };
  const login = (c, email) => c('/api/login', { email, password: 'ArrowHR-Demo!2026' });
  const action = (c, module, name, data) => c('/api/action', { module, action: name, data });
  const readable = async (c, module) => {
    const [status, body] = await c('/api/state');
    assert.equal(status, 200);
    return body.records[module];
  };
  const admin = client(), manager = client(), employee = client(), other = client(), anon = client();

  try {
    const entry = await fetch(base + '/portal/ar/?module=academy');
    assert.equal(entry.status, 200);
    assert.match(entry.headers.get('x-robots-tag'), /noindex/);
    assert.equal(entry.headers.get('cache-control'), 'no-store');
    assert.equal((await anon('/api/state'))[0], 401);
    assert.equal((await login(admin, 'demo@arrowhr.example'))[0], 200);
    assert.equal((await login(manager, 'manager@arrowhr.example'))[0], 200);
    assert.equal((await login(employee, 'employee@arrowhr.example'))[0], 200);
    assert.equal((await other('/api/trial', {
      company: 'Fictional Egypt Company B',
      name: 'Example Admin B',
      email: 'egypt-pilot-b@example.test',
      password: 'SyntheticOnly123!',
    }))[0], 201);

    const course = 'Fictional Cairo course fixture';
    const [courseStatus, courseBody] = await action(admin, 'academy', 'create', {
      title: course,
      status: 'active',
      category: 'Fixture',
      progress: 40,
    });
    assert.equal(courseStatus, 200);
    const courseId = courseBody.records.academy.find(row => row.title === course).id;
    assert.equal((await readable(employee, 'academy')).find(row => row.id === courseId).data.progress, 40);
    assert.equal((await action(employee, 'academy', 'update', { id: courseId, progress: 100 }))[0], 403);
    assert.equal((await action(other, 'academy', 'update', { id: courseId, progress: 100 }))[0], 404);
    assert.equal((await action(admin, 'academy', 'update', { id: courseId, progress: 100, status: 'completed' }))[0], 200);
    assert.equal((await readable(manager, 'academy')).find(row => row.id === courseId).data.progress, 100);
    assert.equal((await readable(other, 'academy')).length, 0);

    const event = 'Fictional Cairo event fixture';
    const [eventStatus, eventBody] = await action(admin, 'events', 'create', {
      title: event, date: '2031-04-10', location: 'Example Office', capacity: 12, status: 'scheduled',
    });
    assert.equal(eventStatus, 200);
    const eventId = eventBody.records.events.find(row => row.title === event).id;
    assert.ok((await readable(employee, 'events')).some(row => row.id === eventId));
    assert.equal((await action(manager, 'events', 'archive', { id: eventId }))[0], 403);
    assert.equal((await action(other, 'events', 'archive', { id: eventId }))[0], 404);
    assert.equal((await readable(other, 'events')).length, 0);

    // Dashboard inputs are recent, role-scoped data. This is not a browser
    // assertion about chart pixels or a completeness/capacity assertion.
    const [employeeRows, managerRows, adminRows, otherRows] = await Promise.all(
      [employee, manager, admin, other].map(c => readable(c, 'employees'))
    );
    assert.deepEqual([employeeRows.length, managerRows.length, adminRows.length, otherRows.length], [1, 2, 6, 1]);
    assert.ok(otherRows.every(row => !adminRows.some(owned => owned.id === row.id)));
    assert.equal((await readable(employee, 'payroll')).length, 0);
    assert.equal((await readable(manager, 'payroll')).length, 0);
    assert.equal((await readable(other, 'payroll')).length, 0);
    assert.ok((await readable(admin, 'payroll')).length > 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
