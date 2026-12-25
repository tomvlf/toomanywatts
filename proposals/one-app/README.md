# One app: make the pages one whole

Status: **proposed** on 2026-12-25 against `main` at `57a050a8`. Nothing in the app is changed. The owner still has
to answer the three questions in section 5; phase 0 does not depend on them.

Method: 21 screens at 390 x 844 and 1392 x 850, in the light and dark default scheme, with one seeded rider (351
activities, 42 GPS rides, a goal plan) and with an empty app, plus the walk Home, Start, ride, save, Back. Not checked:
a real phone or trainer, Safari, Firefox, a running plan, the other seven schemes.

![Now and with a shared frame](now-and-trial.webp)

Top row: now. Bottom row: a trial stylesheet over the running app (Figtree, scheme surfaces, one set of zone colors).

## 1. Finding

The pictures belong together, the frame around them does not, and the pages do not hand over to each other. Cause:
every page was built exactly like its own prototype, and `docs/DESIGN.md` asks for "one world per page", which was
applied to type, buttons and surfaces as well.

| What             | Now                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Typefaces        | 5: system, Figtree (calendar), Albert Sans (activity), Rethink Sans (library, time machine), Gabarito (ride) |
| Private palettes | `--color-library-*` 17, `--color-calendar-*` 20, `--color-sheet-*` 35, `--color-record-*` 33                 |
| `<dialog>`       | 12 components, one of which is the shared `src/lib/ui/Sheet.svelte`                                          |
| Main button      | 7 looks; radius 7, 10, 16 or 99 px, or a circle                                                              |
| Zones            | Two tables of limits and two sets of names                                                                   |
| Older look       | activities, climbs, climb, named climbs (2), workout, editor, chat, track, privacy                           |

## 2. Phase 0: faults

Each with a regression test.

| Fault                                                                                               | Where                                                                      | Fix                                                                                               |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Back after Save ride opens the start screen with "This session is no longer today's recommendation" | `openActivity` in `src/routes/player/+page.svelte:34`                      | `goto(..., { replace: true })`, so Back leaves the cockpit                                        |
| Raw decimals; moving time in ms divided by 60                                                       | `src/routes/tracks/[id]/+page.svelte`                                      | Round; divide by 60,000. Better: drop the page and link to the activity's map                     |
| Customize panel: 404 px of content in 390 px (phone) and 352 px (desktop), no close button          | `analysis/ui/ActivitiesPage.svelte`                                        | Use `Sheet.svelte`. First check whether the blocks-and-rail branch already replaces it            |
| Empty calendar: buttons end at 404 px on a 390 px screen                                            | `.empty` in `coaching/ui/calendar/CalendarPage.svelte:439`                 | `box-sizing: border-box`                                                                          |
| Zone limits 55/76/91/106/121/151 % on Athlete, 55/75/90/105/120/150 % on an activity                | `analysis/domain/zones.ts`, `analysis/domain/activity-streams/measured.ts` | One table in the domain. This can move stored minutes between zones: decide whether to re-analyze |
| Change on Home offers threshold and VO2 max for a planned sweet spot ride                           | `FEELS` in `workouts/domain/services/picks.ts`                             | Question 3                                                                                        |
| `/named-climbs` and `/named-climbs/[id]` have no link from the rest of the app                      |                                                                            | `proposals/climbs-map-and-list` merges them                                                       |
| The sport chosen on Athlete, Time machine or Library is not kept                                    | `selectedSport` in `src/lib/composition.ts` is read there, never written   | Write it on every choice; read it in Library too                                                  |

## 3. The rules to add to DESIGN.md

Replace "One world per page" by **"One frame, many pictures"**: the picture is the page's own, everything around it is
the app's.

1. **Type.** One typeface with tabular figures, set once on `:root`. No `font-family` in a component.
2. **Surfaces.** Cards, panels and sheets take the scheme's `--color-*`. Only the ride and the heatmap are night. The
   library, calendar and sheet surface tokens and the Settings panel's `--color-brand-*` go.
3. **Main button.** A pill of 54 px: `--action` on a surface, white on a picture, a circle in a ride. The word for
   starting is always "Start"; "Open ride" goes.
4. **Chosen item.** Filled with ink, for tabs, sport, day and filter alike.
5. **Panels.** Only `Sheet.svelte`. The ride's options sheet is the same component with the night colors.
6. **Effort.** The zone colors are one set, with one lighter set for the night pages. Easy, Medium, Hard and All out
   have one definition in the shared kernel. Sweet spot has a name, no color of its own.
7. **A planned ride** has one title (`formats/workout-naming.ts`), one shape in zone colors and one Today card, on
   Home, Coach, Calendar, Train, Library, the finish screen and the activity.
8. **Numbers.** One formatter each for a date, a duration, a distance and a clock.
9. **Names.** One name per thing in the menu, the page title and the heading. Chat, Ask and AI assistant become one.
10. **The thread.** A page about a thing links to the things it belongs to.

Checks in `tests/agentic/`: no `font-family` and no `@fontsource` import outside the root, no `<dialog>` outside
`Sheet.svelte`, no `toLocale*String` outside the formatters, and no new private surface tokens.

## 4. Phases

1. **Frame**: rules 1 to 5. Most is tokens and deleting CSS. Update the "exactly like the prototype" sections.
2. **One ride**: rules 6 to 9.
3. **Thread**: activity to its climbs, its planned ride and its week; climb to its rides; heatmap to the rides on a
   road; after Save ride, the week's total beside the result.
4. **Older pages**: merge `analysis/activities-blocks-and-rail` (built; already Figtree, but with its own ride and run
   colors) and build `climbs-map-and-list`, both on the new frame. Then workout, chat (after the pick), editor, privacy.

Each phase: photograph all pages side by side, not only the changed one, in a light and a dark scheme.

## 5. Questions for the owner

1. May the shared frame replace the letters, buttons and panel colors of pages that were chosen "exactly like the
   prototype"? Pictures and layouts stay exact.
2. Figtree everywhere, the ride included? One latin file of 20 kB replaces four of 122 kB together.
3. Is sweet spot Hard, as the Coach plans it, or Medium, as the Library files it? Proposal: Hard. The Library then has
   333 tempo rides under Medium and 2,103 rides under Hard.
