# The code in plain words

This guide is for anyone who wants to know what the app does inside, also without being able to program.
It shows which part does what, how a ride becomes a number on your screen, and how to read a file.

## The idea in one minute

Too Many Watts is a website that works like an app. It helps you train indoors, record outside, look back
at your training and plan what comes next.

Everything happens on your own phone or computer. There is no account and no server that holds your
training. That one choice explains much of the code: the app has to store, calculate and draw everything
itself, also on a cheap phone and without internet.

## Which part does what

The code is split into ten parts, one folder each in `src/lib/contexts`. A part minds its own business and
asks the others only through a few agreed questions. So you can change one part without breaking the rest.

| Part           | What it takes care of                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `riding`       | The ride itself: the clock, recording every second, workouts, virtual gears, saving               |
| `devices`      | Smart trainers and sensors over Bluetooth, and a pretend trainer for trying things out            |
| `outdoor`      | GPS: tracks, routes, automatic pause, and importing old activities                                |
| `workouts`     | The library of workouts and the editor to make your own                                           |
| `analysis`     | All numbers about what you did: power, heart rate, fitness, climbs, the heatmap, the Time machine |
| `coaching`     | The training plan, the daily advice and the calendar                                              |
| `persistence`  | Storing everything on the device, backup, restore and erase                                       |
| `integrations` | Exchanging activities and planned workouts with Intervals.icu, if you connect it                  |
| `ai-chat`      | The chat with an AI adviser. It can suggest a change to your plan; only your button makes it real |
| `app-shell`    | The frame around the pages: menu, settings, colours, working offline                              |

Some folders are shared by all parts:

| Folder                  | What is in it                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `src/routes`            | The pages. The folder name is the address: `src/routes/coach` is the page `/coach`       |
| `src/lib/shared-kernel` | Small basics everyone uses: units, dates, sports, how a number is written, training load |
| `src/lib/formats`       | Reading and writing files: FIT, GPX, ZIP, workout files, backups                         |
| `src/lib/composition`   | The switchboard: it connects the parts to each other and to the real storage and devices |
| `src/lib/ui`            | Pieces of screen that several parts use                                                  |
| `scripts`               | Tools that run while the app is being made, such as building the list of climbs          |
| `e2e`                   | Tests that open the app in a real browser and tap through it                             |
| `tests/agentic`         | Tests that check the code keeps its own rules                                            |

## Inside one part

Each part has the same layers, so once you know one, you know them all.

| Folder           | What is in it                                                           | Compare it with         |
| ---------------- | ----------------------------------------------------------------------- | ----------------------- |
| `domain`         | The rules and the arithmetic. No screens, no storage                    | The recipe              |
| `application`    | What you can do: actions (`use-cases`) and questions (`queries`)        | The cook who follows it |
| `infrastructure` | The outside world: storage, Bluetooth, the internet, background workers | The kitchen equipment   |
| `ui`             | What you see and tap                                                    | The plate on the table  |

`CONTEXT.md` in each part lists its exact words and rules. It is written for programmers.

## Story 1: from a pedal stroke to a number on your screen

1. **The trainer talks.** A trainer or sensor sends readings over Bluetooth. The part
   [`devices`](../src/lib/contexts/devices/domain/ports.ts) turns them into plain numbers. Something that
   was not measured stays unknown and shows as `--`. It is never filled in with a zero.
2. **The ride is recorded.** [`StartSession`](../src/lib/contexts/riding/application/use-cases/StartSession.ts)
   writes down one line for every second.
3. **A safety copy is made.** [`CheckpointRide`](../src/lib/contexts/riding/application/use-cases/CheckpointRide.ts)
   stores the new seconds every minute. If the phone gives up, you lose at most about a minute.
4. **The ride is saved.** [`SaveSession`](../src/lib/contexts/riding/application/use-cases/SaveSession.ts)
   stores it and announces: "a ride was saved".
5. **The numbers are worked out.** The analysis part hears this and puts the ride in a queue,
   [`RunAnalysisQueue`](../src/lib/contexts/analysis/application/use-cases/jobs/RunAnalysisQueue.ts). The
   heavy arithmetic runs in the background, so the screen never freezes. During a ride the queue waits.
6. **The queue is empty.** That is announced too. The coach looks at your plan again, and open pages read
   the new numbers.

## Story 2: from a goal to today's advice

1. **You choose a goal**, a date and the days you can train.
2. **The coach looks back.** It reads what you did before, from the analysis part.
3. **It builds the weeks.** [`goal-season-planner`](../src/lib/contexts/coaching/domain/services/goal-season-planner.ts)
   makes the plan for an event and [`season-planner`](../src/lib/contexts/coaching/domain/services/season-planner.ts)
   the one without. Both pick real workouts from the library.
4. **Safety checks look along.** [`guardrails`](../src/lib/contexts/coaching/domain/services/guardrails.ts)
   compares the plan with limits, for example on how fast training grows. In a plan for an event, fast
   growth only gives a warning.
5. **Every day it looks again.** Rides you did, days you missed and how you feel can change what comes next.
   Every change is stored as a new version with the reason, so you can see why something changed.

The coach follows fixed rules; it does not guess and it is not an AI.
[Coach explained](coach-explained.html) tells what the rules are, and [Coach evidence](coach-evidence.md)
says for each number whether it comes from research, is a rule of thumb, or is a choice of the makers.

## Story 3: where your data is and what can leave

- Training, GPS and chats are stored in the browser's own database on your device. The part `persistence`
  is the only one that sets it up and changes its layout.
- A **migration** changes the layout of that database after an update. Old migrations are never edited,
  because somebody may still have an old version of the app.
- Two things can send your data away, and both are off until you add your own key: Intervals.icu, which then
  syncs in the background, and a question to the AI. Street maps, if you turn them on, ask OpenStreetMap for the
  area you look at.
- During a ride the app asks nothing of Intervals.icu or the AI.

## How to read a file

Every file starts with a few words about what it is for. After that, each function, type and important value
has a comment above it, in grey in most programs. **You can follow a file by reading only the comments.**

```ts
/** A tab the system kills loses at most about this much of the ride. */
export const CHECKPOINT_INTERVAL_MS = 60_000;
```

The comment says why the value is there. `CHECKPOINT_INTERVAL_MS` is its name, and `60_000` is the value: sixty
thousand milliseconds, one minute. The ending often tells the unit: `Ms` is milliseconds, `M` metres, `Kg` kilograms.

| You see                 | It means                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `/** … */` or `// …`    | A comment. For people only; the computer skips it                                    |
| `const`, `let`          | A name for a value. `const` keeps its value, `let` can change                        |
| `function name(…)`      | A small machine: something goes in between the brackets, an answer comes out         |
| `const name = (…) => …` | The same, written shorter                                                            |
| `type`                  | A description of what something looks like, such as "a ride has a date and a length" |
| `null`                  | Unknown or not there. Not the same as zero                                           |
| `if (…)`                | Do this only when …                                                                  |
| `return`                | Give this answer and stop                                                            |
| `ok(…)` and `err('…')`  | "It worked, here is the answer" and "it failed, because …"                           |
| `async` and `await`     | This takes a moment, such as reading from storage; the rest waits for it             |
| `import`                | Borrows something from another file                                                  |
| `$state` and `$derived` | Values on a page: when they change, the screen changes with them                     |
| `bus.emit` and `bus.on` | Announce that something happened, and listen for it                                  |

A file ending in `.svelte` is a piece of screen: first its logic, then what is shown, then its looks. A file
ending in `.test.ts` or `.spec.ts` checks other code. The sentence after `it(` or `test(` says what must be true,
so tests are often the quickest way to learn what a part promises.

## Words you will meet

| Word          | Meaning                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------ |
| Watt          | How hard you push, measured at that moment                                                 |
| FTP           | The power you can hold for about an hour. Many numbers are compared with it                |
| Threshold     | The same idea for power, pace or heart rate: the edge of what you can keep up for long     |
| Zone          | A range from easy to very hard, worked out from the threshold                              |
| Training load | One number for how much a ride asked of you. An hour at your threshold is 100              |
| Fitness       | Your average daily load, in which the past weeks count most (42 days). In code: CTL        |
| Fatigue       | The same over the past week (7 days). In code: ATL                                         |
| Form          | Fitness minus fatigue. In code: TSB                                                        |
| ERG           | The trainer sets the resistance so that you ride exactly the asked power                   |
| Cadence       | How fast you pedal or step, per minute                                                     |
| Decoupling    | Whether your heart rate rises during a ride while your effort stays the same               |
| Taper         | Training less in the last days before an event                                             |
| Recording     | One activity with its measurements                                                         |
| Session       | In the coach: one planned training. In a ride: the ride that is going on                   |
| Worker        | A helper in the background that does heavy work, so the screen stays smooth                |
| Repository    | The clerk who stores something and finds it again                                          |
| Port          | An agreement on what may be asked, without saying who does it. Tests use a simple stand-in |
| Event         | An announcement, such as "a ride was saved"                                                |
| Cache         | A copy kept close by, so it does not have to be fetched or worked out again                |

Programmers find the exact words in [Ubiquitous language](ubiquitous-language.md).

## How the app is checked

- Small tests check single rules, such as "an unknown heart rate never counts as zero".
- Browser tests open the app and use it like you would.
- [`tests/agentic`](../tests/agentic) checks the code itself: that the parts keep to their borders, that no
  unexpected address is contacted, and that every file, function and type has an explanation
  ([`documented.test.ts`](../tests/agentic/documented.test.ts)).

## Where to look first

| You wonder about                      | Start here                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| How training load is worked out       | [`load-math.ts`](../src/lib/shared-kernel/load-math.ts)                               |
| How FTP is estimated                  | [`ftp-estimate.ts`](../src/lib/contexts/analysis/domain/ftp-estimate.ts)              |
| How climbs are found                  | [`climbs.ts`](../src/lib/contexts/analysis/domain/terrain/climbs.ts)                  |
| Why the coach picks a certain workout | [`workout-choice.ts`](../src/lib/contexts/coaching/domain/services/workout-choice.ts) |
| How the last days before an event go  | [`goal-taper.ts`](../src/lib/contexts/coaching/domain/services/goal-taper.ts)         |
| How virtual gears work                | [`gearing.ts`](../src/lib/contexts/riding/domain/gearing.ts)                          |
| What is in a backup                   | [`backup.ts`](../src/lib/formats/backup.ts)                                           |
| What the AI is allowed to do          | [`write-tools.ts`](../src/lib/contexts/ai-chat/infrastructure/acl/write-tools.ts)     |
