# The welcome page

`static/welcome.html` with its files in `static/welcome-assets`, served at `/welcome`, plus the
French and Dutch copies at `/welcome/fr/` and `/welcome/nl/`.

The pages are generated: `scripts/welcome/page.html` is the template with `{{key}}` placeholders
and the words live in `src/lib/contexts/app-shell/ui/messages/welcome/{en,fr,nl}.ts`. After
changing either, run `npm run welcome-i18n`; `scripts/finalize.mjs` refuses a stale copy. See
`docs/i18n.md` for the pattern and for adding a language. Asset addresses in the template are
root-absolute so every copy resolves the same files.

Take the pictures again after a screen on it changed:

```sh
npx playwright test -c docs/welcome/shots.config.ts && node docs/welcome/shots.build.mjs
```

`shots.spec.ts` photographs the app with the sample riders of the end-to-end tests, and with the made-up
year of rides in `roads.ts` for the climbs and the heatmap. It also photographs the page itself
for `share.jpg`; run it twice when a picture in the opening changed, because the share picture shows it.

Check by hand, because no test can:

- The prices under "Next to the others", with the date below the table. Read on 26 December 2026 from
  [TrainerRoad](https://www.trainerroad.com/pricing), [Strava](https://www.strava.com/pricing),
  [TrainingPeaks](https://www.trainingpeaks.com/pricing/for-athletes/) and
  [Intervals.icu](https://www.intervals.icu/). Zwift's page shows its price only to a browser with a
  region, so that one comes from press reports.
- The counts: 2,407 climbs (`static/climbs/manifest.json`), 19 runs and over 3,400 rides without
  copies (`static/workouts/index.json.gz`). `e2e-pwa/welcome.spec.ts` fails when they are off.
- What counts as a climb: 30 m up, 300 m long and 3% (`src/lib/contexts/analysis/domain/terrain/climbs.ts`).
