# Fix the Athlete page layout on phones

Status: built on branch `vibe/athlete-phone-layout`. Investigated 2026-12-26 on local `main` 1c4a20c7,
reported by the owner from their phone ("on my phone the layout is messed up").

## What is wrong

On a phone the Athlete page ("Your body") drew its words over the figure and its three labels over
the figure and over each other, instead of beside it as the prototype
(`docs/prototypes/time-machine/a1-your-body.html`) shows.

| # | Problem | Evidence |
| --- | --- | --- |
| 1 | **The heading crosses the figure's head.** "Very tired" ran through the helmet on the owner's phone. | `before-360x640.png`: "No load yet" through the helmet and face. Measured: on `main` the h1's line boxes intersect the drawn head at 360x640, 360x740 and 393x741; on the fix they do not, at any size tried. |
| 2 | **The labels sit on the figure and overflow the picture.** "187 W" covered the torso, "172 bpm" ran past the right edge. | `before-390x844.png` and `before-360x640.png`. Measured on `main` at 390x844: the heart label's right edge at 383.5px in a 390px picture (the layout keeps 12px), the power label at x=118 over the torso instead of x=12 beside it. |
| 3 | **On short pictures the figure rises into the words.** At 360x640 the drawn helmet stood at 44px from the picture's top, under the heading. | Measured: the room draws the figure at a fixed scale (1.93 px/cm on a phone), while `figureBox` in `body-layout.ts` shrinks its mapping below 520px of picture height. |
| 4 | **Between 500 and 700px of picture width the figure is cut off at the top.** | `before-600x960.png`: the helmet above the picture's top edge. The room switched to its wide scale at `w > 500` while `figureBox` still mapped the picture as narrow (`w > 700`). |
| 5 | **The round tools shrank below 44px.** | The page's `min-width: 0` reset out-specified the components' own minimums (the labels' 7rem pills, measured `min-width: 0px` on `main`). |

## Root causes

1. **Leaked paragraph margins.** `base.css` gives `h1` a bottom margin and the browser gives `p`
   its own; `.says` never reset them, so the words block stood ~43px taller than the prototype's
   and the heading was pushed down over the figure's head. The prototype resets all margins.
2. **Stale label measurement.** `BodyScene.svelte` measured the label buttons once and observed
   only the picture with its `ResizeObserver`. When a value arrived (or the webfont loaded) the
   buttons grew, the picture did not resize, and the labels kept places computed for their old
   sizes — over the figure, over each other, past the edge.
3. **A reset that overrides components.** `.athlete :global(*)` scoped to two classes of
   specificity, tying with `.part` and winning by stylesheet order, so `min-width: 0` beat the
   labels' `min-width: 7rem`.
4. **Two coordinate systems with different rules.** The room (`src/lib/ui/art/athlete.js`) draws
   the figure at a fixed scale with its wide breakpoint at 500px; the label mapping
   (`body-layout.ts`) shrinks with the picture's height and switches at 700px. They are calibrated
   to agree at the reference size (a phone at 390x844, a desktop at 1392x850) and diverge everywhere
   else.

## The fix

- `AthletePanel.svelte`: reset the words' margins; keep the picture at least 32.5rem (520px) tall
  so the label mapping stays at the cap the room's fixed figure scale is calibrated against; lower
  the `min-width` reset to one class of specificity (`:global(.athlete *)`) so component minimums win.
- `BodyScene.svelte`: re-measure when the labels' text or the picture's size changes, and observe
  the label buttons themselves, so places follow the sizes actually rendered.
- `athlete.js` (the room): the same wide breakpoint as `figureBox` (700px), so the drawn figure and
  the label mapping agree on when the picture is wide.
- `e2e/analysis.spec.ts`: the existing "keeps its picture and its three labels whole" test now also
  asserts that no line of the heading touches the drawn figure's head, at 360x640, 360x740,
  390x844 and 1440x900. On `main` that assertion fails at the three phone sizes; on the fix it passes.

## Known follow-up, not touched here

On small landscape windows (about 800x600, or a phone on its side at 844x390) the wide layout's
large type meets a short, narrow picture and the words still cross the figure. This is broken on
`main` in the same way (worse: the figure is cut off there too) and needs a design decision about
the page's landscape layout, not a bug fix.
