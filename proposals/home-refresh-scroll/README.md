# Home refresh scrolling review

Status: implemented on branch `vibe/home-refresh-scroll`; not committed, merged, or pushed. Reviewed from
`45ab7798` (the current `main` after the Time machine merge).

## What the review found

- The Time machine follow-up did not modify Home. The separate `tmw-home-try` experiment was not used or
  changed.
- The existing Home browser test measured the settled `.home` element. It did not reload or measure the
  document, the outer `main` scroller, or the card's own scroll height.
- Production reloads with the real service worker, offline reloads, mobile emulation, and an ordinary
  scaling matrix did not reproduce outer overflow. The development service-worker error notice did
  reproduce the failure at short heights with enlarged text: the card scrolled internally and Start fell
  below `main` (79 px of card overflow at 360×480/20 px, 19 px at 360×540/20 px).
- Home waited for `onMount` to call `setBleed(true)`, unlike the static full-bleed routes. A timeline probe
  did not prove a painted non-bleed frame in the standard development fixture, so this is not claimed as
  the sole root cause. Deriving Home's bleed from its route removes the unnecessary shell toggle.
- The first candidate hid the outer scroller and used sticky actions. Review rejected that as insufficient:
  independent notice scrollers could collapse, and sticky actions could paint over the week, Undo, or rows.
  Later probes also found opposite-direction pixel rounding (a real 1 px scroll when content fitted), card
  padding above the room, title occlusion at large text sizes, and a zero-height week fallback. The final
  change addresses those measured cases rather than merely hiding a scrollbar.

Earlier measurements remain in [production.json](production.json), [matrix.json](matrix.json),
[scaling.json](scaling.json), and [mobile.json](mobile.json). The development notice is a dev-only
reproduction, not a claim that the installed app shows that exact message.

## Final change

- `src/routes/+layout.svelte`: `/` participates in route-derived `bleed`. One persistent `.shell-notices`
  wrapper surrounds the shared notice snippet on every route. It is `display: contents` outside Home, so
  notice components keep their state and other routes keep their flex items; Home makes it one bounded
  region.
- `src/routes/base.css`: Home's outer `main` no longer scrolls. Shell notices share one shrinkable,
  internally scrollable region and a route alert yields beside it. Notice minimums include the real
  components' top border and padding, and shell buttons keep a 44 px target. Home retains
  `min-height: min(20rem, 77%)` at normal heights and 65% at 600 px high or less, so notices yield before
  Home collapses.
- `src/lib/contexts/app-shell/ui/home/HomeFrame.svelte` and `DayPicture.svelte`: the card uses border-box
  sizing. The picture reports its measured words height, and the phone card yields that exact space instead
  of guessing a percentage. The phone title scales inside the existing 2–2.75 rem design range with the
  container width. Wide panels use `align-content: safe center`, keeping both ends reachable when they
  scroll.
- `src/routes/+page.svelte`: the week has a normal-flow scrollport with a two-line minimum. Actions,
  changed/Undo, and rows are not sticky. Only text-constrained layouts place actions before the week; the
  card itself remains the fallback scroller. `src/lib/ui/overflow.ts` distinguishes real overflow from the
  browser's opposite-direction 1 px rounding: fitted content uses `overflow: clip`, while real overflow
  stays `auto`. Without ResizeObserver, the stylesheet safely remains `auto`.
- `e2e/home.spec.ts`: reloads measure document and `main` overflow, actual notice first lines and scroll
  ends, card/room boundaries and title occlusion, real offline/background notices and Dismiss, offline state
  across client navigation, wide-panel ends, rounded versus real week overflow, and constrained
  Swap/Today/Undo reachability. Calendar and Time machine probes follow the persistent notice wrapper.

The service-worker policy is unchanged: updates remain prompt-based, and **Apply update** remains explicit.
This layout change does not force a waiting worker to take over on refresh.

## Verification

- `npm run lint`: **0 errors and 0 warnings**; `npm run test:agentic`: **118 passed**.
- `src/lib/ui/overflow.test.ts`: **2 passed**. The related unit run also passed **145 tests**.
- `CTX=app-shell npm run test:unit:ctx`: **31 files, 147 tests passed**.
- The final impacted run passed architecture (**118 tests**), types, lint, and the related unit tests. Its
  browser phase passed **157 of 158 tests**; the only failure was the constrained-phone test waiting 20 seconds
  for the asynchronous **Swap with today** offer, before any layout assertion. That constrained test passed when
  rerun in isolation (**1.8 s**). The older Swap test passed in the impacted run and an earlier isolated run, but
  hit the same offer timeout in the latest two-test isolated run; this known flake remains separate from layout.
- The focused shared-layout run of app-shell, Calendar, and Time machine passed **46 tests**.
- [verify.spec.ts](verify.spec.ts): **64 reload cases passed** against the final source. The matrix covers
  360 px widths at 480/540/568/640/740/844 px heights, 16/20/24/32 px root text, shell-only and long-notice
  states, plus 320 px, 390×844, 844×390, and 1392×850 cases. Exact measurements: [verify.json](verify.json).
  Across those cases:
  - document and `main` overflow: **0**;
  - Start reachability failures: **0**;
  - standard-size title occlusion failures: **0**;
  - cards outside the room or with a negative picture foot: **0**;
  - zero-height phone week scrollports: **0**;
  - clipped first notice lines: **0**.
- The extreme 360×480/32 px/long-notice Saturday → Swap → Undo probe passed. The rounding probe in
  [week-rounding.spec.ts](week-rounding.spec.ts) and [week-rounding.json](week-rounding.json) records zero
  scroll for fitted content and a reachable 200 px range for genuinely constrained content.
- Light, dark, wide, landscape, first-use, other-day, and Undo screenshots were reviewed, including
  [360×640 at 200%](after-360x640-32-tall.png),
  [390×844 at 200%](after-390x844-32-tall.png),
  [dark 360×640](after-dark-360x640-20-tall.png),
  [other day](after-other-day-360x640-20.png),
  [Undo](after-undo-360x640-20.png), and [wide](after-1392x850-16-shell.png).

At heights up to 600 px with 32 px text, eight matrix cases use the explicit last-resort fallback: the
picture title may give way, while Start, readable notices, a two-line week scrollport, and card scrolling
remain available. This is not a claim that all content fits those short, enlarged cases. Standard 360×640
and 390×844 cases keep both title and Start visible. See
[the short-screen capture](after-360x480-32-tall.png) and
[the extreme Undo capture](after-extreme-undo-360x480-32-tall.png).

The existing asynchronous **Swap with today** offer remains intermittent under a full browser run, as
documented in [the earlier no-scroll record](../no-scroll-screens/README.md). The latest isolated runs
confirm that the constrained layout itself passes; no plan logic was changed for this layout task.

## Probe record

[verify.spec.ts](verify.spec.ts) and [week-rounding.spec.ts](week-rounding.spec.ts) document how to copy
the probes into `e2e/`, run them with the repository's npm script, and remove the copies. Final JSON and
screenshots stay in this directory. Temporary rejected candidate captures and redundant mobile screenshots
were pruned; the earlier numeric records remain.
