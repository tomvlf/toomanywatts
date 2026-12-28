# Vendored Capacitor Android library

Sources of `@capacitor/android` **9.2.1** (MIT license, see `LICENSE` and `package.json`),
vendored so the Android build does not need the npm registry. This is required for the
F-Droid build: F-Droid build servers do not allow `registry.npmjs.org`, while
`capacitor.settings.gradle` normally points the `:capacitor-android` module at
`node_modules/@capacitor/android`.

## Contents

- `capacitor/` — the Android library sources and Gradle files, copied unchanged except:
  - the Gradle Plugin Portal repository was removed from `build.gradle` (F-Droid build
    servers do not allow it; the Android Gradle plugin resolves from `google()` anyway);
  - generated `build/` output was not vendored.
- `LICENSE`, `package.json` — provenance and license of the upstream package.
- `capacitor-cordova` is not vendored: the generated Capacitor settings never included it
  as a Gradle module and this app uses no Cordova plugins.

`android/settings.gradle` includes this directory as the `:capacitor-android` module and
does not apply the generated `capacitor.settings.gradle`.

## Updating

When `@capacitor/android` is bumped in `package.json`:

```sh
npm ci
rm -rf android/vendor/capacitor-android/capacitor/src
cp node_modules/@capacitor/android/capacitor/build.gradle \
   node_modules/@capacitor/android/capacitor/lint.xml \
   node_modules/@capacitor/android/capacitor/lint-baseline.xml \
   node_modules/@capacitor/android/capacitor/proguard-rules.pro \
   android/vendor/capacitor-android/capacitor/
cp -r node_modules/@capacitor/android/capacitor/src android/vendor/capacitor-android/capacitor/
cp node_modules/@capacitor/android/LICENSE node_modules/@capacitor/android/package.json \
   android/vendor/capacitor-android/
# Re-apply the Plugin-Portal removal in android/vendor/capacitor-android/capacitor/build.gradle
npm run android:sync && npm run check
```

## Web assets and icons

The web build output is committed under `android/app/src/main/assets/` (including
`capacitor.config.json`, `capacitor.plugins.json` and `res/xml/config.xml`), and the
launcher icons under `android/app/src/main/res/mipmap-*/` are committed too, so the F-Droid
build needs neither npm nor Node.js. Refresh with `npm run android:sync` and
`node scripts/android-icons.mjs`, and commit the result whenever they change.
