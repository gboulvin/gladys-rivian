// -----------------------------------------------------------------------------
// Rivian cloud client (GraphQL API used by the Rivian mobile app).
//
// There is no local API on a Rivian vehicle: everything goes through the
// cloud, hence `transports: ["cloud"]` in the manifest. The API is not
// officially documented; the queries below follow what the community clients
// (the Home Assistant "rivian" integration, rivian-python-client) send.
//
// The session (tokens, never the password) is kept under /data, the only
// writable volume of the container, so a restart does not ask for a new
// one-time code. Nothing here is ever logged: not the tokens, not the password.
//
// `fetch` and the session file are injectable: the tests never touch the
// network nor the disk.
// -----------------------------------------------------------------------------

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const GATEWAY_URL = 'https://rivian.com/api/gql/gateway/graphql';
export const CHROME_URL = 'https://rivian.com/api/gql/chrome/graphql';
export const DEFAULT_SESSION_FILE = '/data/rivian-session.json';

const CLIENT_NAME = 'com.rivian.ios.consumer-apollo-ios';

const CSRF_QUERY =
  'mutation CreateCSRFToken { createCsrfToken { __typename csrfToken appSessionToken } }';

const LOGIN_QUERY = `mutation Login($email: String!, $password: String!) {
  login(email: $email, password: $password) {
    __typename
    ... on MobileLoginResponse { accessToken refreshToken userSessionToken }
    ... on MobileMFALoginResponse { otpToken }
  }
}`;

const LOGIN_OTP_QUERY = `mutation LoginWithOTP($email: String!, $otpCode: String!, $otpToken: String!) {
  loginWithOTP(email: $email, otpCode: $otpCode, otpToken: $otpToken) {
    __typename
    ... on MobileLoginResponse { accessToken refreshToken userSessionToken }
  }
}`;

const VEHICLES_QUERY = `query getUserInfo { currentUser { __typename vehicles { id name vin vehicle { model } } } }`;

// Every telemetry the integration exposes. Each one is `{ value, timeStamp }`.
const VEHICLE_STATE_FIELDS = [
  'batteryLevel',
  'batteryLimit',
  'distanceToEmpty',
  'chargerState',
  'chargerStatus',
  'cabinClimateInteriorTemperature',
  'cabinPreconditioningStatus',
  'vehicleMileage',
  'doorFrontLeftLocked',
  'doorFrontRightLocked',
  'doorRearLeftLocked',
  'doorRearRightLocked',
  'closureFrunkLocked',
  'closureLiftgateLocked',
  'closureSideBinLeftLocked',
  'closureSideBinRightLocked',
  'closureTailgateLocked',
  'closureTonneauLocked',
];

const VEHICLE_STATE_QUERY = `query GetVehicleState($vehicleID: String!) {
  vehicleState(id: $vehicleID) {
    __typename
    gnssLocation { latitude longitude timeStamp }
    ${VEHICLE_STATE_FIELDS.map((field) => `${field} { value timeStamp }`).join('\n    ')}
  }
}`;

// Deadline of every request: `fetch` alone waits up to 5 minutes for a silent
// server.
export const REQUEST_TIMEOUT_MS = 15_000;

/** An error the user can act on (bad credentials, one-time code needed...). */
export class RivianAuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RivianAuthError';
    this.code = code;
  }
}

export function createRivianClient({
  fetchImpl = (...args) => fetch(...args),
  sessionFile = DEFAULT_SESSION_FILE,
} = {}) {
  let csrf = null; // { csrfToken, appSessionToken }
  let session = null; // { accessToken, refreshToken, userSessionToken, email }
  let pendingOtp = null; // { email, otpToken }
  let sessionLoaded = false;

  async function gql(url, query, variables, headers = {}) {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'apollographql-client-name': CLIENT_NAME,
        ...headers,
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Rivian API answered HTTP ${response.status}`);
    }
    const body = await response.json();
    if (body.errors?.length) {
      const first = body.errors[0];
      const error = new Error(first.message ?? 'Rivian API error');
      error.code = first.extensions?.code;
      throw error;
    }
    return body.data;
  }

  async function ensureCsrf() {
    if (!csrf) {
      csrf = (await gql(CHROME_URL, CSRF_QUERY, {})).createCsrfToken;
    }
    return csrf;
  }

  async function saveSession() {
    try {
      await mkdir(path.dirname(sessionFile), { recursive: true });
      await writeFile(sessionFile, JSON.stringify(session), { mode: 0o600 });
    } catch {
      // Not fatal: the next start asks for a new login.
    }
  }

  async function loadSession() {
    if (sessionLoaded) return;
    sessionLoaded = true;
    try {
      session = JSON.parse(await readFile(sessionFile, 'utf8'));
    } catch {
      session = null;
    }
  }

  function setSession(login, email) {
    session = {
      accessToken: login.accessToken,
      refreshToken: login.refreshToken,
      userSessionToken: login.userSessionToken,
      email,
    };
    pendingOtp = null;
    return saveSession();
  }

  function authHeaders() {
    return {
      'csrf-token': csrf.csrfToken,
      'a-sess': csrf.appSessionToken,
      'u-sess': session.userSessionToken,
    };
  }

  return {
    /** True when a session is ready (restored from /data or just opened). */
    async isLoggedIn(email) {
      await loadSession();
      return Boolean(session) && (!email || session.email === email);
    },

    /**
     * Open a session. Resolves `{ status: 'ok' }`, or `{ status: 'otp_required' }`
     * when Rivian sent a one-time code: call again with `otpCode` filled in.
     */
    async login({ email, password, otpCode }) {
      if (!email || !password) {
        throw new RivianAuthError('missing_credentials', 'Email and password are required');
      }
      await loadSession();
      await ensureCsrf();
      const headers = { 'csrf-token': csrf.csrfToken, 'a-sess': csrf.appSessionToken };

      if (otpCode && pendingOtp?.email === email) {
        const { loginWithOTP } = await gql(
          GATEWAY_URL,
          LOGIN_OTP_QUERY,
          { email, otpCode: String(otpCode).trim(), otpToken: pendingOtp.otpToken },
          headers,
        );
        await setSession(loginWithOTP, email);
        return { status: 'ok' };
      }

      const { login } = await gql(GATEWAY_URL, LOGIN_QUERY, { email, password }, headers);
      if (login.__typename === 'MobileMFALoginResponse') {
        pendingOtp = { email, otpToken: login.otpToken };
        return { status: 'otp_required' };
      }
      await setSession(login, email);
      return { status: 'ok' };
    },

    /** Vehicles of the account: `[{ id, name, vin, model }]`. */
    async getVehicles() {
      await this.requireSession();
      const data = await gql(GATEWAY_URL, VEHICLES_QUERY, {}, authHeaders());
      return (data.currentUser?.vehicles ?? []).map((v) => ({
        id: v.id,
        name: v.name || v.vehicle?.model || 'Rivian',
        vin: v.vin,
        model: v.vehicle?.model ?? null,
      }));
    },

    /** Raw telemetry of one vehicle (see src/devices/vehicle.js to read it). */
    async getVehicleState(vehicleId) {
      await this.requireSession();
      const data = await gql(
        GATEWAY_URL,
        VEHICLE_STATE_QUERY,
        { vehicleID: vehicleId },
        authHeaders(),
      );
      return data.vehicleState;
    },

    async requireSession() {
      await loadSession();
      if (!session) {
        throw new RivianAuthError('not_logged_in', 'Not logged in to Rivian');
      }
      await ensureCsrf();
    },

    /** Forget the session (credentials changed, or the API rejected it). */
    async logout() {
      session = null;
      csrf = null;
      pendingOtp = null;
      await saveSession();
    },
  };
}
