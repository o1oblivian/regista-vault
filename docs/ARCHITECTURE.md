# Architecture

## Principles

1. **Local first.** SQLite is the source of truth. No screen waits on a network.
2. **Pure logic, thin UI.** Anything worth testing (scores, plans, parsing, formatting) is a pure function in its own module. Components only render.
3. **One way in to the database.** Screens use hooks from `src/db/hooks.ts`; hooks use repositories; repositories own SQL. Queries re-run when the tables they watch change (`useLiveQuery`).
4. **Fail visibly, never hang.** Native calls go through `withTimeout` or `safeNative`; startup retries when the database is briefly locked.

## Data

`src/db/migrations/` holds one file per schema version (`v1` to `v6`) and `index.ts` lists them. Migrations are forward-only and each runs in a transaction. The app refuses to open a database written by a newer version rather than corrupt it.

Version 6 makes the data sync-ready without touching any query:

- `updated_at` on `assets`, `maintenance_records` and `documents`, kept current by triggers.
- `deleted_records` receives a tombstone whenever a row is deleted, including cascade deletes.

`src/db/connection.ts` sets `busy_timeout` before anything else and only switches to WAL when it is not already on. That ordering is what prevents the "database is locked" start-up failure when a previous connection is still open.

## Features worth knowing

| Feature | Entry points |
| --- | --- |
| Proof Passport score | `features/assets/logic/proofScore.ts`: weighted checklist (receipt, serial, warranty card, photo, provider, manual) and the next best step. |
| Warranty claim draft | `features/assets/logic/claimMessage.ts` builds the text; shared with the OS share sheet. |
| Verifiable dossier | `services/dossier/`: HTML to PDF with a SHA-256 over the content and a QR link. Verification is local to the device that produced it. |
| Reminders | `features/reminders/`: `reminderPlan.ts` decides what to schedule (pure), `scheduler.ts` talks to `expo-notifications`, `ReminderSync.tsx` keeps them in step with the data. At most 60 are scheduled because iOS keeps 64. |
| CSV export and import | `lib/csv.ts` (RFC 4180, formula-injection guard), `features/settings/collectionCsv.ts` and `collectionImport.ts`. Import skips rows already present (same name, serial, purchase date). |
| Photo size | `features/media/capture.ts` scales pictures to 2048px on the long edge before they are stored. |

## Design system

`src/core/theme/palettes.ts` defines Brass & Ink (dark) and Ivory Paper (light). Brass is the only accent. Red is reserved for danger and never used for value changes. Values show purchase cost, not an invented market price.

## Testing and CI

`npm run check` runs `tsc --noEmit`, ESLint (including `no-floating-promises` and `no-misused-promises`) and the unit tests. `.github/workflows/ci.yml` runs the same plus an Android export.

Not covered by automated tests: anything that needs a device (camera, biometrics, notifications, PDF rendering, haptics, animation).
