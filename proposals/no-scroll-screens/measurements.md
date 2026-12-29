# Measurements: which screens scroll at phone sizes

All numbers are pixels of scroll (`scrollHeight - clientHeight`; 0 = fits). Measured with
`audit.spec.ts` on the seeded coach season, dev-service-worker banner hidden, at the root
font sizes 16 px (default) and 20 px (125%, emulating Android font/display scaling).
"main" is the scroller for full-bleed pages, the document for the rest.

## Home (`/`), before the fix

| Viewport | rem 16 | rem 18 | rem 20 | rem 22 |
| --- | --- | --- | --- | --- |
| 360×640 | 0 | 36 | 111 | 186 |
| 360×740 | 0 | 0 | 11 | 86 |
| 390×844 | 0 | 0 | 0 | 0 |

The `.room` floor `min-height: max(100%, 34rem)` grows with the root font size: 34rem is
544 px at rem 16, 612 px at rem 18, 680 px at rem 20. Whenever the floor exceeded the
height the page actually had, `.home` scrolled and the card slid under the tab bar.

## Home, after the fix

All twelve combinations (360×640, 360×740, 390×844 × rem 16/18/20/22): 0. Also 0 in the
warning state (a two-line coach warning above the picture) and the chosen-other-day state
(two stacked buttons), at rem 16 and 20 on 360×640 and 360×740.

## Calendar (`/calendar`), before the fix

| Viewport | rem 16 | rem 20 |
| --- | --- | --- |
| 360×640 | 71 | 203 |
| 390×844 | 0 | 15 |

The chosen day's card — with its Start action — stood below the first screen.

## Calendar, after the fix

| Viewport | rem 16 | rem 20 |
| --- | --- | --- |
| 360×640 (4-row month) | 0 | 90 |
| 360×640 (5-row month, e2e test) | 0 | — |
| 390×844 | 0 | 0 |
| 1392×850 (wide) | 0 | 0 |

At 125% text on the smallest phone the month plus a usable card no longer fit; the page
scrolls there as the last resort (the card keeps a 10rem floor so it is never squeezed
into an unusable sliver). Everywhere else nothing scrolls; when the window is short the
card's middle scrolls by itself while its actions stay pinned.

## The other screens (after the fix; before differed only on Home and Calendar)

| Route | 360×640 rem 16 | 360×640 rem 20 | 390×844 rem 16 | 390×844 rem 20 | Scrolls by design? |
| --- | --- | --- | --- | --- | --- |
| /coach | 0 | 0 | 0 | 0 | — |
| /chat | 0 | 0 | 0 | 0 | — |
| /player | 0 | 0 | 0 | 0 | — |
| /climbs | 0 | 0 | 0 | 0 | — |
| /heatmap | 0 | 0 | 0 | 0 | — |
| /routes | 0 | 0 | 0 | 0 | — |
| /activities | 17 | 21 | 17 | 21 | yes: the list below the blocks is a scrollable list |
| /athlete | 317 | 470 | 216 | 266 | yes: the zones table stands below the picture on a phone (DESIGN.md) |
| /time-machine | 0 | 0 | 0 | 0 | picture may scroll internally at 125%; the day controls stay visible |
| /library | 778 | 852 | 730 | 794 | yes: a list of workouts |
| /workouts | 778 | 852 | 730 | 794 | yes: a list of workouts |
| /settings | 959 (doc) | 1547 (doc) | 753 (doc) | 993 (doc) | yes: the long settings map |

On /athlete the first screen was checked visually: the figure with its three labels stands fully
on the first screen, and only the zones table below it scrolls into view. The /time-machine row
above records the later follow-up: its earlier 152/284/19/161 px page scrolls are superseded;
the tabs, year and quick days now stay on the first screen, with only the picture allowed to scroll
internally when enlarged content cannot fit. See [the first Time machine record](../time-machine-no-scroll/README.md)
and the [full-width follow-up](../time-machine-full-width/README.md).
