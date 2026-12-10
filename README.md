# Regista

An offline-first passport for the things you own: proof of purchase, warranty dates, serial numbers, service history and a verifiable PDF dossier you can hand to an insurer or a buyer. Everything is stored on the device.

> Regista is the working title. App name, bundle identifiers and store listing are not final; see [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

Built with Expo SDK 57, React Native 0.86, Expo Router and `expo-sqlite`.

## Run it

```bash
npm install
npx expo start --lan      # scan the QR code with Expo Go
```

Expo Go covers everything in the app today. Add a native library and you will need a development build (`npx expo run:android` or `eas build --profile development`).

## Check it

```bash
npm run check             # typecheck + lint + tests, the same as CI
npm run typecheck
npm run lint
npm test
```

Tests run on plain Node (`node:test`, with `node:sqlite` for real migrations), so only code that does not import `react-native` or `expo-*` can be tested. That is why logic lives in small pure modules (`*/logic/`, `lib/`, `db/connection.ts`, `db/migrations/`).

## Where things are

| Path | What lives there |
| --- | --- |
| `src/app/` | Routes only (Expo Router). Thin screens that compose features. |
| `src/features/<name>/` | Screens' building blocks, hooks and pure logic for one area: `assets`, `vault`, `maintenance`, `intake`, `reminders`, `settings`, `subscription`, `catalog`, `media`. |
| `src/db/` | SQLite connection, versioned migrations, repositories, live-query hooks. |
| `src/services/` | Work that touches the outside world: PDF dossier, CSV export and import, biometrics, subscription state. |
| `src/core/theme/` | The Brass & Ink palettes, spacing, radii, typography. |
| `src/lib/` | Small dependency-free helpers: money, dates, CSV, chart paths, retry, timeouts. |
| `src/components/` | Shared UI used by more than one feature. |

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Data and privacy

The collection lives on the phone, and it works with no account. Signing in can sync a household or crew and store a backup, through Supabase. A support message is stored and delivered by Resend. The privacy policy, which is the same text as in the app, is published at <https://o1oblivian.github.io/regista-vault/public/privacy.html>.
