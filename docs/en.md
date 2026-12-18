# Rivian

Rivian vehicles: battery, range, locking, climate control, location.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Rivian** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and sign in with your Rivian account (the one of the Rivian mobile app):

- **Rivian email** and **Rivian password**;
- **One-time code**: Rivian may send a code by SMS or email at the first login. Enter it, save again, then you can empty the field;
- **Distance unit**: kilometers or miles;
- **Refresh interval**: how often the vehicles are read (5 minutes by default). Reading too often can keep the vehicle awake and drain its battery.

The **Test the Rivian connection** button checks the login and counts your vehicles. The password is never logged; only the session tokens are kept, in the integration's private storage.

## Usage

Your vehicles show up in the discovery tab: add them. Each vehicle exposes:

- battery level, range, charge limit;
- charging and plugged-in state;
- doors and closures locked (locked only when everything is locked);
- climate control state and cabin temperature;
- odometer and location (`latitude,longitude`).

## Scenes and dashboards

**Triggers**: _Charging state changed_ (charging started or stopped) and _Lock state changed_ (locked or unlocked), with the vehicle and state as filters and the battery level as a variable. One event is sent per change.

**Action**: _Refresh a vehicle_ reads the vehicle immediately and returns the battery level, range, charging and lock state to the following actions of the scene.

**Widget**: _Rivian vehicle_ shows the battery and range live, the charging, lock and climate state, and a refresh button.

## Limits

- Everything goes through the Rivian cloud (there is no local access); the integration only works for accounts of the countries Rivian serves (United States and Canada).
- The features are **read-only**: locking and climate control cannot be commanded from Gladys yet, because Rivian only accepts those commands from an enrolled phone key.
- Rivian's API is not officially documented and may change without notice.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-rivian/issues).
