// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), handled here by their `key`.
//
// Scene TRIGGERS are the other direction: they are fired when a poll sees a
// transition (see src/devices/vehicle.js).
//
// Throwing fails THIS action only: the scene logs it and continues.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { FEATURE } from './devices/vehicle.js';

const logger = createLogger({ name: 'scenes' });

export function createSceneActions(fleet) {
  return {
    // Read the vehicle NOW (it does not wait for the next poll) and return
    // what a following action can use. The ack is awaited under the action's
    // `timeout_seconds`.
    async refresh_vehicle(gladys, { fields, config }) {
      logger.info(`Scene action refresh_vehicle <- ${fields.device}`);
      const vehicle = fleet.findVehicle(gladys, fields.device);
      if (!vehicle) {
        throw new Error(`Unknown vehicle: ${fields.device}`);
      }
      const snapshot = await fleet.refresh(gladys, vehicle, config);
      return {
        battery_level: snapshot[FEATURE.BATTERY] ?? -1,
        range: snapshot[FEATURE.RANGE] ?? -1,
        charging: snapshot[FEATURE.CHARGING] === 1,
        locked: snapshot[FEATURE.LOCKED] === 1,
      };
    },
  };
}
