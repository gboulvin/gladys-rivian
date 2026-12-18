// -----------------------------------------------------------------------------
// Device type: RIVIAN VEHICLE (R1T, R1S, R2...).
//
// One Gladys device per vehicle of the Rivian account. Its external_id is built
// from the vehicle id Rivian gives (never its name, which the owner can change):
// Gladys keys the history, scenes and dashboards on it.
//
// Everything is READ-ONLY. Rivian only accepts remote commands (lock, climate)
// from an enrolled "phone key", which this integration cannot be: see the docs.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'vehicle';

export const FEATURE = {
  BATTERY: 'battery-level',
  RANGE: 'range',
  CHARGING: 'charging',
  PLUGGED: 'plugged',
  CHARGE_LIMIT: 'charge-limit',
  LOCKED: 'locked',
  CLIMATE: 'climate-on',
  CABIN_TEMPERATURE: 'cabin-temperature',
  ODOMETER: 'odometer',
  LOCATION: 'location',
};

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
export const CHARGING_TRIGGER = 'charging_state_changed';
export const LOCK_TRIGGER = 'lock_state_changed';
export const SCENE_TRIGGER_KEYS = [CHARGING_TRIGGER, LOCK_TRIGGER];

const HEARTBEAT_MS = 30 * 60 * 1000;
const KM_PER_MILE = 1.609344;

// Values of the Rivian telemetry we compare against.
const CLIMATE_ON_VALUES = ['preconditioning', 'on', 'active'];
const NOT_PLUGGED_VALUES = ['chrgr_sts_not_connected', 'charging_disconnected'];

export const distanceUnit = (config) =>
  config.distance_unit === 'mile' ? DEVICE_FEATURE_UNITS.MILE : DEVICE_FEATURE_UNITS.KM;

const kmToUnit = (km, config) => (config.distance_unit === 'mile' ? km / KM_PER_MILE : km);

const round = (value, digits = 0) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export function buildVehicleDevice(gladys, vehicle, config) {
  const ids = gladys.externalIds(DEVICE_TYPE, vehicle.id);
  const unit = distanceUnit(config);
  const feature = (key, name, category, type, extra) => ({
    name,
    external_id: ids.feature(key),
    category,
    type,
    min: 0,
    max: 1,
    read_only: true,
    has_feedback: false,
    keep_history: true,
    ...extra,
  });
  const C = DEVICE_FEATURE_CATEGORIES;
  const T = DEVICE_FEATURE_TYPES;
  return {
    name: vehicle.name,
    external_id: ids.device,
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      feature(
        FEATURE.BATTERY,
        'Battery level',
        C.ELECTRICAL_VEHICLE_BATTERY,
        T.ELECTRICAL_VEHICLE_BATTERY.BATTERY_LEVEL,
        {
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          max: 100,
        },
      ),
      feature(
        FEATURE.RANGE,
        'Range',
        C.ELECTRICAL_VEHICLE_BATTERY,
        T.ELECTRICAL_VEHICLE_BATTERY.BATTERY_RANGE_ESTIMATE,
        {
          unit,
          max: 1000,
        },
      ),
      feature(
        FEATURE.CHARGING,
        'Charging',
        C.ELECTRICAL_VEHICLE_CHARGE,
        T.ELECTRICAL_VEHICLE_CHARGE.CHARGE_ON,
      ),
      feature(
        FEATURE.PLUGGED,
        'Plugged in',
        C.ELECTRICAL_VEHICLE_CHARGE,
        T.ELECTRICAL_VEHICLE_CHARGE.PLUGGED,
      ),
      feature(
        FEATURE.CHARGE_LIMIT,
        'Charge limit',
        C.ELECTRICAL_VEHICLE_CHARGE,
        T.ELECTRICAL_VEHICLE_CHARGE.TARGET_CHARGE_LIMIT,
        {
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          max: 100,
        },
      ),
      feature(FEATURE.LOCKED, 'Locked', C.LOCK, T.LOCK.BINARY),
      feature(
        FEATURE.CLIMATE,
        'Climate control',
        C.ELECTRICAL_VEHICLE_CLIMATE,
        T.ELECTRICAL_VEHICLE_CLIMATE.CLIMATE_ON,
      ),
      feature(
        FEATURE.CABIN_TEMPERATURE,
        'Cabin temperature',
        C.ELECTRICAL_VEHICLE_CLIMATE,
        T.ELECTRICAL_VEHICLE_CLIMATE.INDOOR_TEMPERATURE,
        {
          unit: DEVICE_FEATURE_UNITS.CELSIUS,
          min: -50,
          max: 100,
        },
      ),
      feature(
        FEATURE.ODOMETER,
        'Odometer',
        C.ELECTRICAL_VEHICLE_STATE,
        T.ELECTRICAL_VEHICLE_STATE.ODOMETER,
        {
          unit,
          max: 2_000_000,
        },
      ),
      // Latitude and longitude, "48.85660,2.35220": Gladys has no GPS feature.
      feature(FEATURE.LOCATION, 'Location', C.TEXT, T.TEXT.TEXT, { min: 0, max: 0 }),
    ],
  };
}

const value = (raw, key) => raw?.[key]?.value ?? null;

/**
 * Read the raw telemetry (Rivian GraphQL `vehicleState`) into a flat snapshot,
 * in the units of the features. A telemetry Rivian did not send stays `null`:
 * it is never published as 0.
 */
export function readSnapshot(raw, config) {
  const level = value(raw, 'batteryLevel');
  const range = value(raw, 'distanceToEmpty'); // km
  const mileage = value(raw, 'vehicleMileage'); // meters
  const chargerState = value(raw, 'chargerState');
  const chargerStatus = value(raw, 'chargerStatus');
  const preconditioning = value(raw, 'cabinPreconditioningStatus');
  const temperature = value(raw, 'cabinClimateInteriorTemperature');
  const limit = value(raw, 'batteryLimit');

  const locks = Object.keys(raw ?? {})
    .filter((key) => /Locked$/.test(key))
    .map((key) => raw[key]?.value)
    .filter((v) => typeof v === 'string');

  const gnss = raw?.gnssLocation;
  const hasLocation = Number.isFinite(gnss?.latitude) && Number.isFinite(gnss?.longitude);

  const plugState = chargerStatus ?? chargerState;
  return {
    [FEATURE.BATTERY]: level === null ? null : round(Number(level), 1),
    [FEATURE.RANGE]: range === null ? null : round(kmToUnit(Number(range), config)),
    [FEATURE.CHARGING]: chargerState === null ? null : chargerState === 'charging_active' ? 1 : 0,
    [FEATURE.PLUGGED]: plugState === null ? null : NOT_PLUGGED_VALUES.includes(plugState) ? 0 : 1,
    [FEATURE.CHARGE_LIMIT]: limit === null ? null : round(Number(limit)),
    [FEATURE.LOCKED]: locks.length === 0 ? null : locks.every((v) => v === 'locked') ? 1 : 0,
    [FEATURE.CLIMATE]:
      preconditioning === null
        ? null
        : CLIMATE_ON_VALUES.includes(String(preconditioning).toLowerCase())
          ? 1
          : 0,
    [FEATURE.CABIN_TEMPERATURE]: temperature === null ? null : round(Number(temperature), 1),
    [FEATURE.ODOMETER]: mileage === null ? null : round(kmToUnit(Number(mileage) / 1000, config)),
    [FEATURE.LOCATION]: hasLocation
      ? `${gnss.latitude.toFixed(5)},${gnss.longitude.toFixed(5)}`
      : null,
  };
}

/**
 * Publish a snapshot, and fire the scene triggers for the transitions since
 * `previous` (none on the very first read: it is not a change).
 */
export async function publishSnapshot(gladys, vehicle, snapshot, previous) {
  const ids = gladys.externalIds(DEVICE_TYPE, vehicle.id);
  const states = Object.entries(snapshot)
    .filter(([, state]) => state !== null)
    .map(([key, state]) => ({
      device_feature_external_id: ids.feature(key),
      // A text feature (the location) carries `text`, the others a number.
      ...(typeof state === 'string' ? { text: state } : { state }),
    }));
  await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });

  if (!previous) return;
  // Primitive keys only; the battery is left out when Rivian did not send it.
  const battery =
    snapshot[FEATURE.BATTERY] === null ? {} : { battery_level: snapshot[FEATURE.BATTERY] };
  // One event per TRANSITION, never one per poll.
  if (
    previous[FEATURE.CHARGING] !== null &&
    snapshot[FEATURE.CHARGING] !== null &&
    previous[FEATURE.CHARGING] !== snapshot[FEATURE.CHARGING]
  ) {
    await gladys.publishSceneEvent(CHARGING_TRIGGER, {
      device: ids.device,
      state: snapshot[FEATURE.CHARGING] === 1 ? 'charging' : 'stopped',
      ...battery,
    });
  }
  if (
    previous[FEATURE.LOCKED] !== null &&
    snapshot[FEATURE.LOCKED] !== null &&
    previous[FEATURE.LOCKED] !== snapshot[FEATURE.LOCKED]
  ) {
    await gladys.publishSceneEvent(LOCK_TRIGGER, {
      device: ids.device,
      state: snapshot[FEATURE.LOCKED] === 1 ? 'locked' : 'unlocked',
      ...battery,
    });
  }
}
