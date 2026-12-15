import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';

test('Egypt fixture uses the portal entry point without moving company or role data', async () => {
  Object.assign(process.env, {
    ARROW_HR_DB: ':memory:', ARROW_HR_DEMO: '1',
    ARROW_HR_BIND: '127.0.0.1', ARROW_HR_WORKSPACE_SWITCH_FIXTURE: '1',
    ARROW_HR_DOCUMENTS_FIXTURE: '0',
  });
  delete process.env.ARROW_HR_ORIGIN;
  const { server } = await import('../server.mjs');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const client = () => {
    let cookie = '';
    return async (path, data) => {
      const result = await fetch(base + '/api/' + path, {
        headers: { cookie, ...(data ? { origin: base, 'content-type': 'application/json' } : {}) },
        ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}),
      });
      cookie = result.headers.getSetCookie()[0]?.split(';')[0] || cookie;
      return { status: result.status, body: await result.json() };
    };
  };
  const login = async (c, email, password = 'ArrowHR-Demo!2026') =>
    assert.equal((await c('login', { email, password })).status, 200);
  const action = (c, module, action, data) => c('action', { module, action, data });
  const ok = async (promise) => {
    const { status, body } = await promise;
    assert.equal(status, 200, body.error);
    return body;
  };
  const home = client(), issuer = client(), target = client();
  const p = 'workspace-preview/';
  try {
    for (const locale of ['', 'ar/']) {
      const page = await fetch(base + '/portal/' + locale);
      assert.equal(page.status, 200);
      assert.equal(page.headers.get('cache-control'), 'no-store');
      assert.match(page.headers.get('x-robots-tag'), /noindex/);
      assert.match(await page.text(), /portal\.js/);
    }
    assert.equal((await home('state')).status, 401);
    await login(home, 'demo@arrowhr.example');
    await login(issuer, 'harbour-admin@example.test');
    await login(target, 'harbour-member@example.test', 'ArrowHR-Harbour!2026');

    const configuration = await ok(action(home, 'workflow', 'preview-settings', {
      hireOnboarding: true, leavePayrollReview: false, expensePayrollReview: false, attendancePayrollReview: false,
    }));
    await ok(action(home, 'workflow', 'apply-settings', {
      hireOnboarding: true, leavePayrollReview: false, expensePayrollReview: false,
      attendancePayrollReview: false, token: configuration.token, confirm: true,
    }));
    const vacancy = (await ok(action(home, 'recruiting', 'open-role', {
      title: 'Fictional Cairo pilot vacancy', department: 'Operations',
    }))).records.recruiting.find(x => x.title === 'Fictional Cairo pilot vacancy');
    assert.ok(vacancy);
    const candidate = (await ok(action(home, 'recruiting', 'add-candidate', {
      title: 'Fictional Cairo pilot hire', email: 'cairo-pilot-hire@example.test', requisitionId: vacancy.id,
    }))).records.recruiting.find(x => x.title === 'Fictional Cairo pilot hire');
    assert.ok(candidate);
    for (const step of ['screen', 'interview', 'offer', 'hire'])
      await ok(action(home, 'recruiting', step, { id: candidate.id }));
    const onboarding = (await ok(home('workflow-tasks?kind=onboarding'))).items.find(x => x.sourceId === candidate.id);
    assert.ok(onboarding?.linkedRecordId);
    assert.ok((await ok(home('state'))).records.lifecycle.some(x => x.id === onboarding.linkedRecordId));
    assert.equal((await ok(issuer('workflow-tasks?kind=onboarding'))).items.length, 0);

    const { code } = await ok(issuer(p + 'invitation', { operation: 'issue', confirm: true }));
    const { proof } = await ok(target(p + 'prove', { code }));
    await ok(home(p + 'accept', { code, proof }));
    await ok(home(p + 'switch', { workspace: 'switch-preview-workspace' }));
    const away = await ok(home('state'));
    assert.equal(away.user.role, 'employee');
    assert.equal(away.records.employees.length, 1);
    assert.notEqual(away.records.employees[0].data.department, 'Operations');
    assert.ok(!away.records.lifecycle.some(x => x.id === onboarding.linkedRecordId));
    assert.equal((await home('workflow-tasks?kind=onboarding')).status, 403);
    assert.equal((await action(home, 'organisation', 'set-manager', { employeeId: 'E001', managerUserId: 'demo-manager' })).status, 403);

    await ok(home(p + 'switch', { workspace: 'demo' }));
    await ok(home(p + 'unlink', { password: 'ArrowHR-Demo!2026', confirm: true }));
    assert.equal((await home(p + 'switch', { workspace: 'switch-preview-workspace' })).status, 404);
    assert.equal((await ok(home('state'))).user.role, 'admin');
    assert.ok((await ok(home('workflow-tasks?kind=onboarding'))).items.some(x => x.id === onboarding.id));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
