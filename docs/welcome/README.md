# The welcome page

`static/welcome.html` with its files in `static/welcome-assets`, served at `/welcome`.

Take the pictures again after a screen on it changed:

```sh
npx playwright test -c docs/welcome/shots.config.ts && node docs/welcome/shots.build.mjs
```

`shots.spec.ts` photographs the app with the sample riders of the end-to-end tests, and the page itself
for `share.jpg`; run it twice when a picture in the opening changed, because the share picture shows it.

Check by hand, because no test can:

- The prices under "Next to the others", with the date below the table. Read on 26 December 2026 from
  [TrainerRoad](https://www.trainerroad.com/pricing), [Strava](https://www.strava.com/pricing),
  [TrainingPeaks](https://www.trainingpeaks.com/pricing/for-athletes/) and
  [Intervals.icu](https://www.intervals.icu/). Zwift's page shows its price only to a browser with a
  region, so that one comes from press reports.
- The counts: 2,407 climbs (`static/climbs/manifest.json`), 19 runs and over 3,400 rides without
  copies (`static/workouts/index.json.gz`). `tests/agentic/welcome.test.ts` fails when they are off.
