import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { RivianAuthError, createRivianClient } from '../src/rivian.js';

// A scripted GraphQL server: answers by the name of the operation.
function scriptedFetch(answers) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, headers: init.headers, body, signal: init.signal });
    const name = body.query.match(/(?:mutation|query) (\w+)/)[1];
    const answer = answers[name];
    if (!answer) return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => answer(body.variables) };
  };
  return { fetchImpl, calls };
}

const csrf = () => ({ data: { createCsrfToken: { csrfToken: 'csrf', appSessionToken: 'app' } } });
const session = {
  __typename: 'MobileLoginResponse',
  accessToken: 'a',
  refreshToken: 'r',
  userSessionToken: 'u',
};

async function tempFile() {
  return path.join(await mkdtemp(path.join(tmpdir(), 'rivian-')), 'session.json');
}

test('login stores the session (not the password) and lists the vehicles', async () => {
  const sessionFile = await tempFile();
  const { fetchImpl, calls } = scriptedFetch({
    CreateCSRFToken: csrf,
    Login: () => ({ data: { login: session } }),
    getUserInfo: () => ({
      data: {
        currentUser: {
          vehicles: [{ id: 'v1', name: 'Truck', vin: 'X', vehicle: { model: 'R1T' } }],
        },
      },
    }),
  });
  const client = createRivianClient({ fetchImpl, sessionFile });
  assert.equal(await client.isLoggedIn(), false);
  assert.deepEqual(await client.login({ email: 'me@example.com', password: 'pw' }), {
    status: 'ok',
  });
  assert.deepEqual(await client.getVehicles(), [
    { id: 'v1', name: 'Truck', vin: 'X', model: 'R1T' },
  ]);
  const stored = await readFile(sessionFile, 'utf8');
  assert.ok(stored.includes('"userSessionToken":"u"'));
  assert.ok(!stored.includes('pw'), 'the password is never written');
  const vehiclesCall = calls.at(-1);
  assert.equal(vehiclesCall.headers['u-sess'], 'u');
  assert.equal(vehiclesCall.headers['csrf-token'], 'csrf');
  // A new client (a restart) reuses the stored session.
  assert.equal(
    await createRivianClient({ fetchImpl, sessionFile }).isLoggedIn('me@example.com'),
    true,
  );
  assert.equal(
    await createRivianClient({ fetchImpl, sessionFile }).isLoggedIn('other@example.com'),
    false,
  );
});

test('a one-time code is requested, then accepted', async () => {
  const { fetchImpl } = scriptedFetch({
    CreateCSRFToken: csrf,
    Login: () => ({ data: { login: { __typename: 'MobileMFALoginResponse', otpToken: 'tok' } } }),
    LoginWithOTP: (vars) => {
      assert.equal(vars.otpToken, 'tok');
      assert.equal(vars.otpCode, '123456');
      return { data: { loginWithOTP: session } };
    },
  });
  const client = createRivianClient({ fetchImpl, sessionFile: await tempFile() });
  const credentials = { email: 'me@example.com', password: 'pw' };
  assert.deepEqual(await client.login(credentials), { status: 'otp_required' });
  assert.deepEqual(await client.login({ ...credentials, otpCode: ' 123456 ' }), { status: 'ok' });
  assert.equal(await client.isLoggedIn(), true);
});

test('login without credentials is a RivianAuthError', async () => {
  const client = createRivianClient({
    fetchImpl: async () => assert.fail('no request'),
    sessionFile: await tempFile(),
  });
  await assert.rejects(client.login({ email: '', password: '' }), RivianAuthError);
});

test('GraphQL errors and HTTP errors are thrown', async () => {
  const { fetchImpl } = scriptedFetch({
    CreateCSRFToken: csrf,
    Login: () => ({ errors: [{ message: 'bad', extensions: { code: 'UNAUTHENTICATED' } }] }),
  });
  const client = createRivianClient({ fetchImpl, sessionFile: await tempFile() });
  await assert.rejects(
    client.login({ email: 'a@b.c', password: 'x' }),
    (e) => e.code === 'UNAUTHENTICATED',
  );
  const down = createRivianClient({
    fetchImpl: scriptedFetch({}).fetchImpl,
    sessionFile: await tempFile(),
  });
  await assert.rejects(down.login({ email: 'a@b.c', password: 'x' }), /HTTP 500/);
});

test('reading a vehicle without a session fails with not_logged_in', async () => {
  const client = createRivianClient({
    fetchImpl: async () => assert.fail('no request'),
    sessionFile: await tempFile(),
  });
  await assert.rejects(client.getVehicleState('v1'), (e) => e.code === 'not_logged_in');
});

test('getVehicleState returns the telemetry, logout forgets the session', async () => {
  const { fetchImpl, calls } = scriptedFetch({
    CreateCSRFToken: csrf,
    Login: () => ({ data: { login: session } }),
    GetVehicleState: (vars) => ({
      data: { vehicleState: { batteryLevel: { value: 50 }, id: vars.vehicleID } },
    }),
  });
  const client = createRivianClient({ fetchImpl, sessionFile: await tempFile() });
  await client.login({ email: 'a@b.c', password: 'x' });
  const state = await client.getVehicleState('v1');
  assert.equal(state.batteryLevel.value, 50);
  assert.match(calls.at(-1).body.query, /distanceToEmpty/);
  await client.logout();
  assert.equal(await client.isLoggedIn(), false);
});

test('every request carries a deadline, so a silent server cannot block the integration', async () => {
  const { fetchImpl, calls } = scriptedFetch({
    CreateCSRFToken: csrf,
    Login: () => ({ data: { login: session } }),
  });
  const client = createRivianClient({ fetchImpl, sessionFile: await tempFile() });
  await client.login({ email: 'me@example.com', password: 'pw' });
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.ok(call.signal instanceof AbortSignal);
  }
});
