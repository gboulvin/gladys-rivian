import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createFleet } from '../src/devices/index.js';
import { VEHICLE_STATUS_WIDGET, createWidgets, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { VEHICLE, createFakeClient } from './support/fakeRivian.js';

const config = normalizeConfig({ email: 'me@example.com', password: 'secret' });

async function setup({ connect = true } = {}) {
  const fleet = createFleet(createFakeClient());
  if (connect) await fleet.connect(config);
  const gladys = createFakeGladys();
  return { fleet, gladys, widget: createWidgets(fleet)[VEHICLE_STATUS_WIDGET] };
}
const getContent = (widget, gladys, settings = {}) =>
  widget.get(gladys, { settings, language: 'en', units: 'metric', config });

test('the vehicle_status content is rendered exactly as sent', async () => {
  const { fleet, gladys, widget } = await setup();
  assert.deepEqual(validateWidgetContent(await getContent(widget, gladys)), []);
  await fleet.refresh(gladys, VEHICLE, config);
  assert.deepEqual(validateWidgetContent(await getContent(widget, gladys)), []);
});

test('the status rows follow the last snapshot', async () => {
  const { fleet, gladys, widget } = await setup();
  await fleet.refresh(gladys, VEHICLE, config);
  const status = (await getContent(widget, gladys)).components.find((c) => c.type === 'status');
  assert.equal(status.items.length, 3);
  assert.equal(status.items[1].value.en, 'Locked');
});

test('the live tiles reference features the vehicle publishes', async () => {
  const { fleet, gladys, widget } = await setup();
  const featureIds = new Set(
    fleet.buildDiscoveredDevices(gladys, config)[0].features.map((f) => f.external_id),
  );
  const tiles = (await getContent(widget, gladys)).components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) assert.ok(featureIds.has(tile.device_feature), tile.device_feature);
});

test('the widget can target a vehicle chosen in its settings', async () => {
  const { gladys, widget } = await setup();
  const device = gladys.externalIds('vehicle', VEHICLE.id).device;
  assert.deepEqual(validateWidgetContent(await getContent(widget, gladys, { device })), []);
});

test('without a vehicle, the widget explains what to do', async () => {
  const { gladys, widget } = await setup({ connect: false });
  const content = await getContent(widget, gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the refresh button reads the vehicle and answers a short toast', async () => {
  const { gladys, widget } = await setup();
  const button = (await getContent(widget, gladys)).components.find((c) => c.type === 'button');
  const message = await widget.action(gladys, {
    actionKey: button.action.key,
    params: button.action.params,
    settings: {},
    config,
  });
  assert.ok(message.en && message.en.length <= 200);
  assert.ok(gladys.fake.states.length > 0, 'the states were published');
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys, widget } = await setup();
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, settings: {}, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges the widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, [VEHICLE_STATUS_WIDGET]);
});
