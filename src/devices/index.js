// -----------------------------------------------------------------------------
// Fleet: the vehicles of the Rivian account, their last snapshot, and the
// dispatch of Gladys' calls (discovery, poll, refresh) to them.
//
// The vehicles are not known at build time: they come from the Rivian account
// once logged in, so this registry is created at runtime (see index.js) with
// the Rivian client injected, which lets the tests use a fake one.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { RivianAuthError } from '../rivian.js';
import { text } from '../i18n.js';
import { DEVICE_TYPE, buildVehicleDevice, publishSnapshot, readSnapshot } from './vehicle.js';

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

export const CONNECTION_MESSAGES = {
  missing_credentials: text(
    'Enter your Rivian email and password in the configuration.',
    'Saisissez votre e-mail et votre mot de passe Rivian dans la configuration.',
    'Geben Sie Ihre Rivian-E-Mail und Ihr Passwort in der Konfiguration ein.',
    'Introduzca su correo y contraseña de Rivian en la configuración.',
  ),
  otp_required: text(
    'Rivian sent you a code: enter it in "One-time code" and save.',
    'Rivian vous a envoyé un code : saisissez-le dans « Code à usage unique » et enregistrez.',
    'Rivian hat Ihnen einen Code gesendet: Geben Sie ihn unter „Einmalcode“ ein und speichern Sie.',
    'Rivian le envió un código: introdúzcalo en «Código de un solo uso» y guarde.',
  ),
  login_failed: text(
    'Rivian refused the login: check your email and password.',
    'Rivian a refusé la connexion : vérifiez votre e-mail et votre mot de passe.',
    'Rivian hat die Anmeldung abgelehnt: Prüfen Sie E-Mail und Passwort.',
    'Rivian rechazó el inicio de sesión: compruebe su correo y contraseña.',
  ),
  unreachable: text(
    'The Rivian cloud cannot be reached, retrying.',
    'Le cloud Rivian est injoignable, nouvel essai en cours.',
    'Die Rivian-Cloud ist nicht erreichbar, neuer Versuch läuft.',
    'No se puede acceder a la nube de Rivian, reintentando.',
  ),
};

/** Message of the `test_connection` manifest action. */
export async function testConnection(fleet, config) {
  const result = await fleet.connect(config);
  if (!result.ok) return CONNECTION_MESSAGES[result.reason];
  const n = fleet.vehicles.length;
  return text(
    `Connected to Rivian: ${n} vehicle(s) found.`,
    `Connecté à Rivian : ${n} véhicule(s) trouvé(s).`,
    `Mit Rivian verbunden: ${n} Fahrzeug(e) gefunden.`,
    `Conectado a Rivian: ${n} vehículo(s) encontrado(s).`,
  );
}

export function createFleet(client) {
  let vehicles = [];
  const snapshots = new Map(); // vehicle id -> last snapshot
  const lastReads = new Map(); // vehicle id -> timestamp of the last read

  const find = (gladys, externalId) =>
    vehicles.find((v) => gladys.externalIds(DEVICE_TYPE, v.id).device === externalId);

  const fleet = {
    get vehicles() {
      return vehicles;
    },

    snapshotOf: (vehicleId) => snapshots.get(vehicleId) ?? null,

    findVehicle: find,

    /**
     * Log in (or reuse the stored session) and load the vehicles. Resolves
     * `{ ok: true }` or `{ ok: false, reason }` with a key of CONNECTION_MESSAGES.
     */
    async connect(config) {
      try {
        if (!(await client.isLoggedIn(config.email))) {
          const { status } = await client.login({
            email: config.email,
            password: config.password,
            otpCode: config.otp_code,
          });
          if (status === 'otp_required') return { ok: false, reason: 'otp_required' };
        }
        vehicles = await client.getVehicles();
        return { ok: true };
      } catch (err) {
        if (err instanceof RivianAuthError) return { ok: false, reason: err.code };
        // A rejected session or credentials (HTTP 401/403, GraphQL error):
        // forget the session so the next attempt logs in again.
        if (err.code || /HTTP 40[13]/.test(err.message)) {
          await client.logout();
          return { ok: false, reason: 'login_failed' };
        }
        return { ok: false, reason: 'unreachable' };
      }
    },

    buildDiscoveredDevices: (gladys, config) =>
      vehicles.map((vehicle) => buildVehicleDevice(gladys, vehicle, config)),

    /** Read one vehicle now, publish its states, fire the triggers. */
    async refresh(gladys, vehicle, config) {
      const raw = await client.getVehicleState(vehicle.id);
      const snapshot = readSnapshot(raw, config);
      const previous = snapshots.get(vehicle.id) ?? null;
      snapshots.set(vehicle.id, snapshot);
      lastReads.set(vehicle.id, Date.now());
      await publishSnapshot(gladys, vehicle, snapshot, previous);
      return snapshot;
    },

    /**
     * `onPoll` dispatcher: Gladys polls once a minute, the refresh interval of
     * the config (`poll_frequency`, seconds) is applied by skipping polls.
     * Resolves true when the vehicle was read.
     */
    async poll(gladys, device, config) {
      const vehicle = find(gladys, device.external_id);
      if (!vehicle) return false;
      const lastRead = lastReads.get(vehicle.id);
      if (
        lastRead !== undefined &&
        Date.now() - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
      ) {
        return false;
      }
      await fleet.refresh(gladys, vehicle, config);
      return true;
    },
  };
  return fleet;
}
