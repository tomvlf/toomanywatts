# Too Many Watts — Privacy Policy (DRAFT)

> **DRAFT for the Android app and the web app. Before publishing:** fill in the contact
> email and effective date, and host this page on the project site (the Play Console and the
> F-Droid metadata link to it). Bracketed placeholders must not remain.

Effective date: [DATE]
Contact: [EMAIL]

Too Many Watts is a local-first training app. Your training data, GPS tracks, chats and
settings are stored **on your device only**. The app has no accounts, no analytics, no
advertising SDKs and no telemetry: nothing is sent to us or to any server by default.

## What leaves your device, and only when you choose it

- **Intervals.icu sync** — when you connect and sync, your intervals.icu API key is stored on
  your device and sent only to `https://intervals.icu`.
- **Strava uploads** — only activities you explicitly choose to upload go to Strava.
- **AI chat** — if you bring your own API key, it is stored on your device and sent only to
  the LLM provider you chose. A chat message leaves the device only when you send it.
- **OpenStreetMap tiles** — map tiles are requested only after you opt in; viewed tiles may be
  cached on your device until you opt out or erase the app's data.

Everything else — workouts, plans, rides, routes, coach calculations — stays on your device.
The deterministic coach runs locally and is not medical advice.

## Permissions the Android app asks for

- **Location** — to record your rides, including with the screen off, through a foreground
  service that runs only while you actively record. Location is never accessed when no ride
  is recording, and background location access is not requested.
- **Bluetooth** — to connect heart-rate straps, cadence/speed sensors and smart trainers you
  choose. Scanning is never used to derive your location.
- **Notifications** — the ride-recording foreground service notification.
- **Wake lock** — only when you opt in to keeping the screen on during a ride.

The app remains usable when Bluetooth or location is unavailable; indoor, simulator and
manual fallbacks keep working.

## Backups and files you export

Backup and export files are gzip JSON written to your device or downloads. They contain your
private training, GPS and chat data and are **not encrypted** — store them accordingly. API
keys and credentials are never included in backups. Importing a backup replaces local data
and always asks for typed confirmation first.

## Data you can delete

- **Erase local data** in Settings deletes all app data after typed confirmation.
- **Uninstalling** the Android app or clearing the browser's site data removes the app's
  stored data from that device.
- Data already sent to a third party (Intervals.icu, Strava, an LLM provider, OpenStreetMap)
  is governed by that provider's own policy; you can delete it there as well.

## Children

The app is not directed at children under 13 and collects no data from anyone.

## Changes to this policy

Any change will be posted on this page with a new effective date. Release updates are published
only through the app stores or the project's release page, never during a ride.
