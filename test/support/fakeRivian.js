// A fake Rivian client for the tests: no network, no disk.
export const VEHICLE = { id: '01-abc', name: 'My R1T', vin: 'VIN123', model: 'R1T' };

export const rawState = (overrides = {}) => ({
  gnssLocation: { latitude: 37.4, longitude: -122.1 },
  batteryLevel: { value: 76.4 },
  batteryLimit: { value: 80 },
  distanceToEmpty: { value: 241 },
  chargerState: { value: 'charging_disconnected' },
  chargerStatus: { value: 'chrgr_sts_not_connected' },
  cabinClimateInteriorTemperature: { value: 21.5 },
  cabinPreconditioningStatus: { value: 'undefined' },
  vehicleMileage: { value: 12_345_000 },
  doorFrontLeftLocked: { value: 'locked' },
  doorFrontRightLocked: { value: 'locked' },
  closureFrunkLocked: { value: 'locked' },
  ...overrides,
});

export function createFakeClient({ state = rawState(), loggedIn = true, loginStatus = 'ok' } = {}) {
  const client = {
    state,
    loggedIn,
    logins: [],
    loggedOut: 0,
    async isLoggedIn() {
      return client.loggedIn;
    },
    async login(args) {
      client.logins.push(args);
      if (loginStatus === 'ok') client.loggedIn = true;
      return { status: loginStatus };
    },
    async getVehicles() {
      return [VEHICLE];
    },
    async getVehicleState() {
      return client.state;
    },
    async logout() {
      client.loggedOut += 1;
      client.loggedIn = false;
    },
  };
  return client;
}
