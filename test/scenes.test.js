import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createFleet } from '../src/devices/index.js';
import { CHARGING_TRIGGER, LOCK_TRIGGER } from '../src/devices/vehicle.js';
import { createSceneActions } from '../src/scenes.js';
import { normalizeConfig } from '../src/config.js';
import { VEHICLE, createFakeClient, rawState } from './support/fakeRivian.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ email: 'me@example.com', password: 'secret' });
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

async function setup(state) {
  const client = createFakeClient({ state });
  const fleet = createFleet(client);
  await fleet.connect(config);
  return { client, fleet, actions: createSceneActions(fleet), gladys: createFakeGladys() };
}

test('refresh_vehicle reads the vehicle now and returns the declared outputs', async () => {
  const { actions, gladys } = await setup(rawState({ chargerState: { value: 'charging_active' } }));
  const device = gladys.externalIds('vehicle', VEHICLE.id).device;
  const outputs = await actions.refresh_vehicle(gladys, { fields: { device }, config });
  assert.deepEqual(outputs, { battery_level: 76.4, range: 241, charging: true, locked: true });
  const declared = keysOf(declarationOf('scene_actions', 'refresh_vehicle').outputs);
  for (const key of Object.keys(outputs)) {
    assert.ok(declared.includes(key), `output "${key}" is not declared, the core would drop it`);
  }
  assert.equal(gladys.fake.lastState(`${device}:battery-level`), 76.4);
});

test('refresh_vehicle fails for an unknown vehicle', async () => {
  const { actions, gladys } = await setup();
  await assert.rejects(
    actions.refresh_vehicle(gladys, { fields: { device: 'nope' }, config }),
    /Unknown vehicle/,
  );
});

for (const [key, change] of [
  [CHARGING_TRIGGER, { chargerState: { value: 'charging_active' } }],
  [LOCK_TRIGGER, { doorFrontLeftLocked: { value: 'unlocked' } }],
]) {
  test(`${key} is fired with only declared, primitive keys`, async () => {
    const { client, fleet, gladys } = await setup();
    await fleet.refresh(gladys, VEHICLE, config);
    client.state = rawState(change);
    await fleet.refresh(gladys, VEHICLE, config);
    const [event] = gladys.fake.sceneEvents;
    assert.equal(event.key, key);
    const trigger = declarationOf('scene_triggers', key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(event.data)) {
      assert.ok(declared.includes(name), `data.${name} is not declared, the core would drop it`);
      assert.ok(value === null || typeof value !== 'object', `data.${name} must be a primitive`);
    }
    const options = trigger.fields.find((f) => f.key === 'state').options.map((o) => o.value);
    assert.ok(options.includes(event.data.state));
    assert.equal(event.data.device, gladys.externalIds('vehicle', VEHICLE.id).device);
  });
}
