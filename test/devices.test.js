import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_UNITS, DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createFleet, testConnection } from '../src/devices/index.js';
import { FEATURE, readSnapshot } from '../src/devices/vehicle.js';
import { normalizeConfig } from '../src/config.js';
import { VEHICLE, createFakeClient, rawState } from './support/fakeRivian.js';

const config = normalizeConfig({ email: 'me@example.com', password: 'secret' });

async function connectedFleet(options) {
  const client = createFakeClient(options);
  const fleet = createFleet(client);
  await fleet.connect(config);
  return { client, fleet };
}

test('the vehicles of the account become one device each', async () => {
  const { fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  const devices = fleet.buildDiscoveredDevices(gladys, config);
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, VEHICLE.name);
  assert.equal(devices[0].external_id, gladys.externalIds('vehicle', VEHICLE.id).device);
});

test('Gladys accepts the discovery payload', async () => {
  const { fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(fleet.buildDiscoveredDevices(gladys, config));
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('every feature carries the columns Gladys needs to create it', async () => {
  const { fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  for (const device of fleet.buildDiscoveredDevices(gladys, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(feature.name, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the vehicle is polled once a minute', async () => {
  const { fleet } = await connectedFleet();
  const [device] = fleet.buildDiscoveredDevices(createFakeGladys(), config);
  assert.equal(device.should_poll, true);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
});

test('the distance features follow the unit of the config', async () => {
  const { fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  const units = (cfg) =>
    fleet
      .buildDiscoveredDevices(gladys, cfg)[0]
      .features.filter((f) =>
        [FEATURE.RANGE, FEATURE.ODOMETER].some((k) => f.external_id.endsWith(k)),
      )
      .map((f) => f.unit);
  assert.deepEqual(units(config), [DEVICE_FEATURE_UNITS.KM, DEVICE_FEATURE_UNITS.KM]);
  assert.deepEqual(units(normalizeConfig({ distance_unit: 'mile' })), [
    DEVICE_FEATURE_UNITS.MILE,
    DEVICE_FEATURE_UNITS.MILE,
  ]);
});

test('readSnapshot maps the telemetry, converting the units', () => {
  const snapshot = readSnapshot(rawState(), config);
  assert.equal(snapshot[FEATURE.BATTERY], 76.4);
  assert.equal(snapshot[FEATURE.RANGE], 241);
  assert.equal(snapshot[FEATURE.ODOMETER], 12345);
  assert.equal(snapshot[FEATURE.CHARGING], 0);
  assert.equal(snapshot[FEATURE.PLUGGED], 0);
  assert.equal(snapshot[FEATURE.LOCKED], 1);
  assert.equal(snapshot[FEATURE.CLIMATE], 0);
  assert.equal(snapshot[FEATURE.CABIN_TEMPERATURE], 21.5);
  assert.equal(snapshot[FEATURE.LOCATION], '37.40000,-122.10000');
  const miles = readSnapshot(rawState(), normalizeConfig({ distance_unit: 'mile' }));
  assert.equal(miles[FEATURE.RANGE], 150);
});

test('one unlocked closure makes the vehicle unlocked', () => {
  const snapshot = readSnapshot(rawState({ closureFrunkLocked: { value: 'unlocked' } }), config);
  assert.equal(snapshot[FEATURE.LOCKED], 0);
});

test('a missing telemetry stays null and is never published as 0', async () => {
  const { fleet } = await connectedFleet({ state: { batteryLevel: { value: 50 } } });
  const gladys = createFakeGladys();
  await fleet.refresh(gladys, VEHICLE, config);
  const ids = gladys.externalIds('vehicle', VEHICLE.id);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.BATTERY)), 50);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.RANGE)), undefined);
  assert.equal(readSnapshot(undefined, config)[FEATURE.LOCKED], null);
});

test('refresh publishes the states of the vehicle', async () => {
  const { fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  await fleet.refresh(gladys, VEHICLE, config);
  const ids = gladys.externalIds('vehicle', VEHICLE.id);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.BATTERY)), 76.4);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.LOCKED)), 1);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read is not a change');
});

test('the poller reads at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  const device = { external_id: gladys.externalIds('vehicle', VEHICLE.id).device };
  assert.equal(await fleet.poll(gladys, device, config), true);
  for (let minute = 1; minute < 5; minute += 1) {
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(await fleet.poll(gladys, device, config), false, `skipped at ${minute} min`);
  }
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES - 50);
  assert.equal(await fleet.poll(gladys, device, config), true);
});

test('the poller ignores an unknown device', async () => {
  const { fleet } = await connectedFleet();
  assert.equal(await fleet.poll(createFakeGladys(), { external_id: 'nope' }, config), false);
});

test('charging start and stop fire charging_state_changed, once per transition', async () => {
  const { client, fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  await fleet.refresh(gladys, VEHICLE, config);
  client.state = rawState({ chargerState: { value: 'charging_active' } });
  await fleet.refresh(gladys, VEHICLE, config);
  await fleet.refresh(gladys, VEHICLE, config);
  client.state = rawState({ chargerState: { value: 'charging_complete' } });
  await fleet.refresh(gladys, VEHICLE, config);
  const events = gladys.fake.sceneEvents;
  assert.deepEqual(
    events.map((e) => [e.key, e.data.state]),
    [
      ['charging_state_changed', 'charging'],
      ['charging_state_changed', 'stopped'],
    ],
  );
  assert.equal(events[0].data.device, gladys.externalIds('vehicle', VEHICLE.id).device);
  assert.equal(events[0].data.battery_level, 76.4);
});

test('locking and unlocking fire lock_state_changed', async () => {
  const { client, fleet } = await connectedFleet();
  const gladys = createFakeGladys();
  await fleet.refresh(gladys, VEHICLE, config);
  client.state = rawState({ doorFrontLeftLocked: { value: 'unlocked' } });
  await fleet.refresh(gladys, VEHICLE, config);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => [e.key, e.data.state]),
    [['lock_state_changed', 'unlocked']],
  );
});

test('connect asks for the one-time code when Rivian requires it', async () => {
  const client = createFakeClient({ loggedIn: false, loginStatus: 'otp_required' });
  const result = await createFleet(client).connect(config);
  assert.deepEqual(result, { ok: false, reason: 'otp_required' });
  assert.equal(client.logins[0].password, 'secret');
});

test('connect reports missing credentials, a refused login and an unreachable cloud', async () => {
  const { RivianAuthError } = await import('../src/rivian.js');
  const failing = (error) => {
    const client = createFakeClient({ loggedIn: false });
    client.login = async () => {
      throw error;
    };
    return client;
  };
  const connect = (error) => createFleet(failing(error)).connect(config);
  assert.equal(
    (await connect(new RivianAuthError('missing_credentials', 'x'))).reason,
    'missing_credentials',
  );
  assert.equal((await connect(new Error('Rivian API answered HTTP 401'))).reason, 'login_failed');
  assert.equal((await connect(new Error('fetch failed'))).reason, 'unreachable');
});

test('testConnection answers a multi-language message', async () => {
  const fleet = createFleet(createFakeClient());
  const ok = await testConnection(fleet, config);
  assert.match(ok.en, /1 vehicle/);
  for (const lang of ['fr', 'de', 'es']) assert.ok(ok[lang]);
  const bad = await testConnection(
    createFleet(createFakeClient({ loggedIn: false, loginStatus: 'otp_required' })),
    config,
  );
  assert.match(bad.en, /code/);
});
