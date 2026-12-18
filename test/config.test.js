import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values and trims the identifiers', () => {
  const config = normalizeConfig({
    email: ' me@example.com ',
    distance_unit: 'mile',
    otp_code: ' 123456 ',
  });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.distance_unit, 'mile');
  assert.equal(config.otp_code, '123456');
});

test('normalizeConfig coerces numeric strings and rejects unknown units', () => {
  const config = normalizeConfig({ poll_frequency: '600', distance_unit: 'parsec' });
  assert.equal(config.poll_frequency, 600);
  assert.equal(config.distance_unit, 'km');
});

test('normalizeConfig falls back to the default for an invalid interval', () => {
  assert.equal(
    normalizeConfig({ poll_frequency: 'abc' }).poll_frequency,
    DEFAULT_CONFIG.poll_frequency,
  );
});
