# Remove frame-mounted bottles

The bike drawings no longer put bottles or cages on the frame:

- the detailed shared drawing loses its two frame bottles and cages;
- the older shared drawing loses its single frame bottle and cage;
- the bike-fill `water` option is gone from the rider and parked-bike drawing APIs.

The standalone bottles that encode fitness and form are unchanged. The app copies were regenerated with `proposals/your-rider-in-the-whole-app/port.mjs`, and the welcome bundle with `npm run welcome-land`.

## Verification

- `npm run test:impacted -- --no-e2e` — passed, including types, lint, architecture checks and related unit tests.
- `npm run build` — passed after regenerating `static/welcome-assets/land.js`.
- Playwright Chromium at 390 x 844 checked Home, Library, Time machine, Train and `welcome.html`; none contained the removed path signatures or a page error.
- Screenshots: [Home](home-phone.png), [Library](library-phone.png), [Time machine](time-machine-phone.png), [Welcome](welcome-phone.png).

The app screenshots show the known dev-only “Offline support unavailable” service-worker message. It is not a page error; the production build passes.
