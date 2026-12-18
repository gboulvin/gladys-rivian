// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration.
//
// This file only wires the SDK to the fleet (src/devices/), the scene actions
// and the widget. Handlers are registered BEFORE connect().
//
// The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR from the environment: `new GladysIntegration()`
// is enough.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { CONNECTION_MESSAGES, createFleet, testConnection } from './src/devices/index.js';
import { createRivianClient } from './src/rivian.js';
import { createSceneActions } from './src/scenes.js';
import { createWidgets, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const fleet = createFleet(createRivianClient());
const sceneActions = createSceneActions(fleet);
const widgets = createWidgets(fleet);

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

// Log in, publish the vehicles and report the status shown in Gladys.
async function synchronize() {
  const result = await fleet.connect(config);
  if (!result.ok) {
    logger.warn(`Rivian connection not ready: ${result.reason}`);
    await gladys.setConnectionStatus(false, CONNECTION_MESSAGES[result.reason]);
    return;
  }
  // Idempotent (upsert by external_id): the distance unit follows the config.
  await gladys.publishDiscoveredDevices(fleet.buildDiscoveredDevices(gladys, config));
  await gladys.setConnectionStatus(true);
  refreshWidgets(gladys);
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the vehicles');
  if (fleet.vehicles.length === 0) {
    await synchronize();
    return;
  }
  await gladys.publishDiscoveredDevices(fleet.buildDiscoveredDevices(gladys, config));
});

// --- Polling: Gladys asks to refresh a device --------------------------------
gladys.onPoll(async (device) => {
  if (await fleet.poll(gladys, device, config)) {
    refreshWidgets(gladys);
  } else {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest action: "Test the Rivian connection" button --------------------
gladys.onAction('test_connection', () => testConnection(fleet, config));

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(sceneActions)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(widgets)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, config }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  await synchronize();
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await synchronize();
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys.setConnectionStatus(false, CONNECTION_MESSAGES.unreachable).catch(() => {});
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Rivian integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
