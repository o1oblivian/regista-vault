# Regista

An offline-first passport for the things you own: proof of purchase, warranty dates, serial numbers, service history and a verifiable PDF dossier you can hand to an insurer or a buyer. Everything is stored on the device.

> Regista is the working title. App name, bundle identifiers and store listing are not final; see [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

Built with Expo SDK 58, React Native 0.88, Expo Router and `expo-sqlite`.

## Run it

```bash
npm install
npx expo start --lan      # scan the QR code with Expo Go
```

Expo Go runs the app. In-app purchases (RevenueCat) need a development build (`npx expo run:android` or `eas build --profile development`), and so does any native library you add later.

## Check it

```bash
npm run check             # typecheck + lint + tests + architecture rules, the same as CI
npm run typecheck
npm run lint
npm test
npm run architecture      # layer directions, import cycles, files no screen uses
```

Tests run on plain Node (`node:test`, with `node:sqlite` for real migrations), so only code that does not import `react-native` or `expo-*` can be tested. That is why logic lives in small pure modules (`*/logic/`, `domain/`, `lib/`, `db/connection.ts`, `db/migrations/`).

## Where things are

| Path | What lives there |
| --- | --- |
| `src/app/` | Routes only (Expo Router). Thin screens that compose features. |
| `src/features/<name>/` | Everything for one area of the product: screens' building blocks, hooks and pure logic. See the list below. |
| `src/domain/` | Pure rules and vocabulary that both the database and the features use: categories, account types, plan tiers, reminder schedules, tax regions. |
| `src/db/` | SQLite connection, versioned migrations (`v1` to `v30`), repositories, live-query hooks. |
| `src/services/` | Work that touches the outside world, one folder per concern: `auth`, `backup`, `dossier` (PDF), `export` (CSV and records packs), `household`, `purchases`, `supabase`, `sync`. `productCatalogSearch.ts` stays at the top because the Supabase edge functions import it. |
| `src/core/` | App-wide plumbing: the Brass & Ink theme (`theme/`), start-up and splash handling (`startup/`). |
| `src/lib/` | Small helpers with no feature knowledge: money, dates, CSV, retry, timeouts. A few wrap one Expo module (`haptics`, `mediaStorage`, `discardTemp`). |
| `src/components/` | Shared UI used by more than one feature. |
| `src/config/`, `src/types/`, `src/test/` | Environment flags, shared types, test factories. |
| `supabase/` | SQL migrations and edge functions (Deno). |
| `scripts/` | `ci/` (Codemagic signing and versioning), `assets/` (icon and artwork builders), `dev/` (local tools: live search probe, preview server, screenshot export). |

Feature folders in `src/features/`:

| Group | Folders |
| --- | --- |
| Collection | `assets` (list, detail, form, resale, proof score), `add` (add flow, product search), `catalog` (product catalogue, `models/` data), `maintenance`, `reminders`, `records` (work records and packs), `vault` (documents, lock), `media` (photos and documents), `bin` |
| Scanning and reading | `scan` (barcode and QR routing, serial and plate readers), `capture` (reading text from photos) |
| Value and claims | `claims`, `coverage`, `tax`, `registry`, `find`, `recalls` |
| Account and sync | `account`, `auth`, `household`, `sync`, `subscription`, `onboarding`, `settings`, `legal` |

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Data and privacy

The collection lives on the phone, and the first 15 items need no account. A plan, which lifts that limit, belongs to an account. Signing in can sync a household or crew and store a backup of each item, including its photos and documents, through Supabase. A support message is stored and delivered by Resend. The privacy policy, which is the same text as in the app, is published at <https://o1oblivian.github.io/regista-vault/public/privacy.html>.
