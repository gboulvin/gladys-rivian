// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. This module provides the defaults and normalizes the
// received object, so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the manifest `default` values.
export const DEFAULT_CONFIG = {
  email: '',
  password: '',
  otp_code: '',
  distance_unit: 'km', // 'km' | 'mile'
  // Seconds between two reads of a vehicle. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls. A Rivian left
  // parked stays asleep, but polling too often keeps it awake and drains it.
  poll_frequency: 300,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const poll = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    otp_code: String(raw.otp_code ?? '').trim(),
    distance_unit: raw.distance_unit === 'mile' ? 'mile' : 'km',
    poll_frequency: Number.isFinite(poll) ? poll : DEFAULT_CONFIG.poll_frequency,
  };
}
