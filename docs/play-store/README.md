# Play Store graphics

The feature graphic uses the app's own artwork. The screenshots use fictional training
data from the existing end-to-end fixtures; they contain no real athlete data.

| Play Console slot    | Files                                      | Dimensions  |
| -------------------- | ------------------------------------------ | ----------- |
| Feature graphic      | [feature-graphic.png](feature-graphic.png) | 1024 × 500  |
| Phone                | [phone/](phone/)                           | 1080 × 1920 |
| 7-inch tablet        | [tablet-7/](tablet-7/)                     | 1920 × 1080 |
| 10-inch tablet       | [tablet-10/](tablet-10/)                   | 1920 × 1080 |
| Chromebook / desktop | [desktop/](desktop/)                       | 1920 × 1080 |

**Before uploading:** these are captures of the shared app in Chromium at the stated
viewport sizes, not captures from the Android app or a Chromebook. The Android emulator
crashed on this machine. Verify each screenshot against the Android release on the
corresponding device; recapture any screen that differs. In particular, a desktop
browser viewport is not a Chromebook compatibility test.

Suggested alt text, in filename order:

1. Time machine comparing a runner's estimated 5 km time.
2. Running workout selection in the workout library.
3. Coach's road to a gran fondo and the coming training week.
4. Training calendar showing workouts and the selected day's session.
5. Cycling workout library showing the selected effort and duration.

To regenerate the feature graphic and screenshots from the repository root:

```sh
node docs/play-store/feature-graphic.mjs
npm run test:e2e -- --config docs/play-store/screenshots.config.ts
```

Screenshots are saved in PNG format without alpha; both tablets and desktop use
landscape 16:9 layouts. The device scale factors affect output resolution, not the
underlying layout. Review images after changes to the app or test fixtures.
