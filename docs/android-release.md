# Android release runbook (phase 4)

Status: **DRAFT prepared 2026-12-28.** Signing keys and store accounts belong to the owner;
every step here is ready to execute once they exist. Companion documents:
[privacy notice](../src/routes/privacy/+page.svelte), [Play Store listing](play-store-listing.md),
[F-Droid metadata draft](fdroid/app.toomanywatts.tmw.yml).

## Channels

| Channel          | Artifact                                        | Signing                              | Updates                          |
| ---------------- | ----------------------------------------------- | ------------------------------------ | -------------------------------- |
| Play Store       | signed `app-release.aab` (Internal testing)     | Play upload key (owner)              | automatic Internal testing upload; staged rollout from Play Console |
| Direct APK       | signed `app-release.apk` on GitHub Releases     | separate release key (owner)         | manual release uploads           |
| F-Droid          | APK built from source by the F-Droid build server | none needed from us                | fdroiddata versions              |

## Signing keys (owner)

- Use **separate keys per channel**; never sign a release with the debug keystore.
- Generate an upload key, for example:
  `keytool -genkeypair -v -keystore tmw-upload.jks -alias tmw -keyalg RSA -keysize 2048 -validity 10000`.
  Use `-storetype JKS` when the store and key passwords must differ; PKCS12 requires them to match.
- Store keys and passwords in a password manager plus one offline encrypted backup.
  **Never** commit them to this repository, paste them into PRs, or print them in CI logs.
- Key storage locations (owner fills in): Play upload key — …; direct-APK key — …
- **Direct-APK CI release workflow** (`.github/workflows/release-android.yml`, manual
  dispatch): the owner creates the repository secrets below once, then dispatches the workflow
  with the release tag. It builds, signs, verifies the APK signature with `apksigner`, publishes
  the GitHub release and deletes the keystore from the runner. It refuses to run while any
  secret is missing and never prints secret values.
  - `TMW_KEYSTORE_BASE64` — the release keystore, base64-encoded
  - `TMW_KEYSTORE_PASSWORD` — keystore password
  - `TMW_KEY_ALIAS` / `TMW_KEY_PASSWORD` — key alias and key password
  Raise `versionCode` and `versionName` in `android/app/build.gradle` before every release: the
  workflow refuses a tag that does not match `versionName`, or that was released before. It runs in
  the `android-release` GitHub environment; add yourself there as a required reviewer, and move the
  four secrets to it, so nothing is signed without your approval. The Gradle build signs only when `TMW_KEYSTORE_FILE` is set; otherwise the
  release APK stays unsigned, which is what the F-Droid build server needs.

### Play Store AAB automation

`.github/workflows/release-play.yml` builds and uploads a signed AAB to the **Internal
testing** track. It is manual-dispatch only and uses the `play-release` GitHub environment;
configure that environment with a required reviewer before dispatching. The environment
secrets are:

- `TMW_PLAY_KEYSTORE_BASE64` — base64-encoded Play upload keystore (not the direct-APK key)
- `TMW_PLAY_KEYSTORE_PASSWORD`
- `TMW_PLAY_KEY_ALIAS` / `TMW_PLAY_KEY_PASSWORD`
- `PLAY_SERVICE_ACCOUNT_JSON` — raw JSON key for a Google Cloud service account

For the service account, enable the Android Publisher API in Google Cloud, create a service
account and JSON key, then invite its `client_email` in Play Console → Users and permissions
and grant only the app release/upload permission. The app `app.toomanywatts.tmw` must already
exist in Play Console. Keep the JSON in the environment secret; never commit it.

To release:

1. Bump `versionCode` and `versionName` in `android/app/build.gradle`; `versionCode` must be
   higher than the previous Play upload.
2. In GitHub Actions, choose **Play Store AAB release → Run workflow**, select the commit or
   tag containing that bump, and enter the same `versionName`.
3. The workflow checks the version, builds `bundleRelease`, verifies the AAB with `jarsigner`,
   saves `tmw-play-aab` as an Actions artifact, and uploads it to Internal testing. It never
   targets production and deletes both credential files afterward.

Play App Signing uses the upload key to verify this AAB and re-signs it with the Play app
signing key. The AAB is available at
`android/app/build/outputs/bundle/release/app-release.aab` on the runner and as the workflow
artifact for manual recovery.

## Build a release APK (local or CI)

```sh
npm ci
npm run build
npx cap sync android
# Add a signingConfig to the release buildType in android/app/build.gradle,
# reading keystore path and passwords from environment variables (never committed).
cd android && gradle assembleRelease
# Artifact: android/app/build/outputs/apk/release/app-release.apk
```

Bump `versionCode` / `versionName` in `android/app/build.gradle` (`defaultConfig`) per release
(today: `2` / `1.1`). The Android CI workflow (`.github/workflows/android.yml`) pins the
toolchain: Node 24, JDK 21 (temurin), Gradle 9.8.2, Android SDK `platforms;android-37.2` +
`build-tools;37.0.0` — use the same versions for release builds.

**Why the APK holds plain `.json` instead of `.json.gz`:** AGP's `mergeAssets` packs the
`.json.gz` files from `android/app/src/main/assets/public/` decompressed, under the `.json`
name (verified with AGP 9.4.1: the merged assets and the APK contain `workouts/index.json`
and `climbs/*.json`, never the `.gz`). The web gateways therefore fetch each
`*.json.gz` file first and, on HTTP 404, retry the same path with the `.json` name
(`workout-library.http.ts`, `named-climb-catalog.http.ts`, `climb-atlas.http.ts`); every
reader already accepts plain JSON as well as gzip. The browser target keeps using the
`.json.gz` files from the service-worker precache unchanged.

## Play Store (owner account)

1. Create the app in Play Console with the upload key; start on the **internal testing track**.
2. Listing texts: [play-store-listing.md](play-store-listing.md). The privacy
   policy is the app's own page, <https://toomanywatts.eu/privacy>; it covers the Android app too.
3. **Data safety form**: no data collected; no data shared with third parties except at the
   user's explicit action (Intervals.icu sync, chosen LLM API, opt-in
   OpenStreetMap tiles, and a copy through Android's own backup that is off until the user
   switches it on); all traffic uses HTTPS; the user can delete all data in app
   (Settings › Erase local data) or by uninstalling.
4. **Background location declaration**: location is used only while the user actively records
   a ride, through a foreground service of type `location` that keeps recording with the
   screen off. No location access exists when no ride is recording, and
   `ACCESS_BACKGROUND_LOCATION` is deliberately **not** requested.
5. Release path: use `release-play.yml` for the internal-track upload → close testing on the
   owner's devices (manual protocols in `plans/pending/android-app.md` §2.5 and §3.4, results
   recorded in the PR) → staged rollout from Play Console.

## Direct APK

- Publish the signed `app-release.apk` on GitHub Releases (or the project site); users allow
  installs from unknown sources on their device.
- **Update policy: store and release uploads only.** The app never updates itself and never
  activates an update during a ride — the same rule the service worker follows on the web.

## F-Droid

- Metadata (final): [fdroid/app.toomanywatts.tmw.yml](fdroid/app.toomanywatts.tmw.yml) —
  versionName 1.0 / versionCode 1 pinned to a main commit, `subdir: android` for the Gradle
  project. Copy it to `fdroiddata/metadata/app.toomanywatts.tmw.yml` and add the icon as
  `fdroiddata/icons/app.toomanywatts.tmw.png` (from `static/icons/512.png`). No sizes or
  hashes go in metadata — F-Droid computes them at build time.
- Reproducible build inputs: Node 24 (`package.json` engines), `npm ci` with the committed
  lockfile, JDK 21, Android SDK `platforms;android-37.2` + `build-tools;37.0.0`, Gradle 9.8.2,
  AGP as pinned in `android/build.gradle`.
- **Verified 2026-12-28 (local builds):** the native Gradle build succeeds with `--offline`
  once dependencies are cached, and its Maven dependencies come from Google Maven and Maven
  Central (F-Droid-allowed hosts). Two npm dependencies remain: the web build (`npm ci`,
  proven to fail offline with `ENOTCACHED` against `registry.npmjs.org`, which F-Droid build
  servers do not allow) and the native library itself (`capacitor.settings.gradle` points
  `:capacitor-android` at `node_modules/@capacitor/android`).
- **Implemented and verified 2026-12-28:** the web assets, launcher icons and Capacitor
  config under `android/app/src/main/assets/` are committed, the Capacitor Android library
  is vendored under `android/vendor/capacitor-android` (see its README), and
  `android/settings.gradle` uses the vendored module. A clean clone **without node_modules**
  then builds with `gradle --offline assembleRelease` — no npm registry needed. The remaining
  step is the owner pushing that commit (branch `vibe/fdroid-offline-build`; it contains
  binary assets, and the agent environment can only push text). CI re-verifies the normal
  build on the PR; afterwards, submit the fdroiddata merge request with the metadata draft.
- Dependency audit below must stay clean; re-run it before every submission.

## Dependency audit (2026-12-28)

JavaScript dependencies bundled into the app (from `package.json` + installed licenses):

| Package              | License      |
| -------------------- | ------------ |
| @tmcw/togeojson      | BSD-2-Clause |
| @xmldom/xmldom       | MIT          |
| browser-fs-access    | Apache-2.0   |
| downsample-lttb      | MIT          |
| fflate               | MIT          |
| fit-file-parser      | MIT          |
| idb                  | ISC          |
| leaflet              | BSD-2-Clause |
| zod                  | MIT          |

Native bridge: `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` 9.2.1 — **MIT**
(the plan assumed Apache-2.0; the packages actually declare MIT, verified from their
`package.json`). Android/Gradle: AndroidX appcompat, coordinatorlayout, core-splashscreen
(Apache-2.0) and `capacitor-android` (MIT); the Android Gradle plugin is build-time only.

**No Firebase or other Google services, no play-services-location** (the recorder uses the
framework `LocationManager`), no analytics or crash-reporting SDKs. The Google services
Gradle plugin was removed from `android/build.gradle` in the release-docs PR; the app has no
push notifications. Test-only dependencies (JUnit, Espresso) are not packaged. Re-verify with
`npm ls --omit=dev` and `gradle dependencies` before the F-Droid submission.

## Open tasks

- [ ] owner: create the signing keys and store accounts; fill in the key storage locations
- [ ] owner: host the privacy policy and fill the contact email in the drafts
- [ ] owner: run the manual device protocols (plan §2.5 screen-off, §3.4 BLE) and record results
- [ ] owner: submit the fdroiddata merge request with the final metadata
  (`docs/fdroid/app.toomanywatts.tmw.yml`) and the icon (`fdroiddata/icons/app.toomanywatts.tmw.png`);
  needs a GitLab account for fdroiddata
- [ ] agent: dispatch `.github/workflows/release-android.yml` once the direct-APK TMW_* secrets exist
- [ ] agent: dispatch `.github/workflows/release-play.yml` once the play-release environment and Play secrets exist
