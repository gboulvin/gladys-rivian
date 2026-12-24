# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

### Fixed

- A Rivian server that never answers no longer blocks the integration for up to five minutes: every request now gives up after 15 seconds.

## [1.1.0] - 2026-12-18

### Added

- First version of the Rivian integration, created from the Gladys JavaScript template.
- Rivian cloud login (email, password, one-time code) with a session kept in `/data`; one device per vehicle of the account.
- Read-only vehicle features: battery level, range, charge limit, charging, plugged in, doors locked, climate control, cabin temperature, odometer and location.
- Scene triggers `charging_state_changed` and `lock_state_changed`, scene action `refresh_vehicle`, dashboard widget `vehicle_status`, and the "Test the Rivian connection" action.
- Manifest texts and documentation in English, French, German and Spanish; the integration is declared cloud-only and limited to the US and Canada.

### Changed

- The SDK `@gladysassistant/integration-sdk` is already at its latest version (0.16.1).

### Removed

- The demo devices, weather provider, scene trigger/action and widget of the template.

[Unreleased]: https://github.com/gboulvin/gladys-rivian/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-rivian/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-rivian/releases/tag/v1.1.0
