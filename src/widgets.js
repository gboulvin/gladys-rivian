// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`), declarative content rendered by Gladys.
//
// `vehicle_status`: battery and range as LIVE tiles (they follow the published
// states), charging / lock / climate rows computed from the last snapshot, and
// a refresh button.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE } from './devices/vehicle.js';
import { text } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

export const VEHICLE_STATUS_WIDGET = 'vehicle_status';
const ACTIONS = { REFRESH: 'refresh' };

const on = (label, icon, onText, offText, state, onColor = WIDGET_COLORS.SUCCESS) => ({
  label,
  icon,
  value:
    state === null
      ? text('Unknown', 'Inconnu', 'Unbekannt', 'Desconocido')
      : state
        ? onText
        : offText,
  color: state === null ? WIDGET_COLORS.NEUTRAL : state ? onColor : WIDGET_COLORS.NEUTRAL,
});

export function createWidgets(fleet) {
  return {
    [VEHICLE_STATUS_WIDGET]: {
      async get(gladys, { settings }) {
        logger.debug(`onWidgetGet <- ${VEHICLE_STATUS_WIDGET}`);
        const vehicle =
          (settings?.device && fleet.findVehicle(gladys, settings.device)) || fleet.vehicles[0];
        if (!vehicle) {
          return {
            ttl_seconds: 60,
            components: [
              {
                type: 'text',
                text: text(
                  'No Rivian vehicle yet: check the integration configuration.',
                  "Aucun véhicule Rivian pour l'instant : vérifiez la configuration.",
                  'Noch kein Rivian-Fahrzeug: Konfiguration prüfen.',
                  'Aún no hay vehículo Rivian: revise la configuración.',
                ),
              },
            ],
          };
        }
        const ids = gladys.externalIds('vehicle', vehicle.id);
        const snapshot = fleet.snapshotOf(vehicle.id);
        const flag = (key) => (snapshot?.[key] == null ? null : snapshot[key] === 1);
        return {
          ttl_seconds: 120,
          components: [
            {
              type: 'value',
              label: text('Battery', 'Batterie', 'Akku', 'Batería'),
              icon: 'battery-charging',
              device_feature: ids.feature(FEATURE.BATTERY),
            },
            {
              type: 'value',
              label: text('Range', 'Autonomie', 'Reichweite', 'Autonomía'),
              icon: 'navigation',
              device_feature: ids.feature(FEATURE.RANGE),
            },
            {
              type: 'status',
              items: [
                on(
                  text('Charging', 'Recharge', 'Laden', 'Carga'),
                  'zap',
                  text('Charging', 'En charge', 'Lädt', 'Cargando'),
                  text('Not charging', 'Pas en charge', 'Lädt nicht', 'No carga'),
                  flag(FEATURE.CHARGING),
                  WIDGET_COLORS.INFO,
                ),
                on(
                  text('Doors', 'Ouvrants', 'Türen', 'Puertas'),
                  'lock',
                  text('Locked', 'Verrouillé', 'Verriegelt', 'Cerrado'),
                  text('Unlocked', 'Déverrouillé', 'Entriegelt', 'Abierto'),
                  flag(FEATURE.LOCKED),
                ),
                on(
                  text('Climate', 'Climatisation', 'Klima', 'Clima'),
                  'thermometer',
                  text('On', 'Active', 'An', 'Activo'),
                  text('Off', 'Arrêtée', 'Aus', 'Apagado'),
                  flag(FEATURE.CLIMATE),
                  WIDGET_COLORS.INFO,
                ),
              ],
            },
            {
              type: 'button',
              label: text('Refresh', 'Rafraîchir', 'Aktualisieren', 'Actualizar'),
              icon: 'refresh-cw',
              style: 'secondary',
              // Declared here and sent back as-is: the handler never receives
              // user input.
              action: { key: ACTIONS.REFRESH, params: { device: ids.device } },
            },
          ],
        };
      },

      async action(gladys, { actionKey, params, config }) {
        logger.info(`onWidgetAction <- ${VEHICLE_STATUS_WIDGET}.${actionKey}`);
        if (actionKey === ACTIONS.REFRESH) {
          const vehicle = fleet.findVehicle(gladys, params.device);
          if (!vehicle) throw new Error('Unknown vehicle');
          await fleet.refresh(gladys, vehicle, config);
          return text(
            'Vehicle refreshed.',
            'Véhicule rafraîchi.',
            'Fahrzeug aktualisiert.',
            'Vehículo actualizado.',
          );
        }
        throw new Error(`Unknown widget action: ${actionKey}`);
      },
    },
  };
}

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  gladys.requestWidgetRefresh(VEHICLE_STATUS_WIDGET);
}
