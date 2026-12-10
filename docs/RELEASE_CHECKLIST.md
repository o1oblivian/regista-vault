# Release checklist

Items marked **name** wait for the final app name.

## Identity (name)

- [ ] Final app name and slug
- [ ] `app.json`: `name`, `slug`, `scheme`, `ios.bundleIdentifier`, `android.package` (`com.regista.vault`)
- [ ] Real app icon, adaptive icon and splash artwork (the files in `assets/images` are still the Expo template)
- [ ] Privacy policy: the in-app copy (`src/features/legal/privacyCopy.ts`) and the public page (`public/privacy.html`, the URL for the store listings) carry the same sentences and the same "last updated" date
- [ ] Support inbox: `supabase/migrations/0014_support_requests.sql` run, and a test message from Settings > Contact support arrives in `support_requests`
- [ ] Store listing: name, subtitle, description, screenshots

## Accounts (name)

- [ ] Apple Developer and Google Play Console accounts
- [ ] `eas init` to link the Expo project (adds `extra.eas.projectId`)
- [ ] Update `eas.json` submit profiles with real credentials

## Product

- [ ] Create the Supabase, RevenueCat, Apple and Google projects and add the keys: see `BACKEND_SETUP.md` (the code is written; none of it has run against a live project)
- [ ] Sandbox-test a purchase, restore purchases, Apple sign in, Google sign in, backup and restore, delete account (needs a development build, not Expo Go)
- [ ] Plan screen copy lists features that do not exist yet; trim it to what ships before charging for it
- [ ] Crash reporting (Sentry or similar)
- [ ] Replace the Honda sample photo and decide whether the sample collection ships

## Verified on a real device (none of this has been verified yet)

- [ ] Fresh install starts without the "database is locked" screen
- [ ] Brand visuals, count-up and chart animation, Vault unlock ceremony
- [ ] Haptics
- [ ] Reminders: turn on, permission prompt, a notification arrives, tapping it opens the item
- [ ] PDF dossier renders and shares; QR verification link opens
- [ ] CSV export opens in a spreadsheet; the same file imports back without duplicates
- [ ] Serial barcode scan fills the form field
- [ ] Large camera photo is stored at a sensible size
- [ ] Reduce Motion and larger text sizes
- [ ] Light and dark appearance

## Build

```bash
npm run check
npx eas-cli@latest build --profile preview --platform android
```
