// SPDX-License-Identifier: Apache-2.0
import type { Page } from '@playwright/test';
import type { Recording } from '../../src/lib/contexts/analysis/domain/model';
import type {
	Phase,
	Plan,
	PlannedSession,
	PlanWeek
} from '../../src/lib/contexts/coaching/domain/model';
import type { GoalAssessment } from '../../src/lib/contexts/coaching/domain/goal-model';

/**
 * Fixture for the Coach "Pull the road" page, built per
 * proposals/coach-pull-the-road/README.md section 11.1 from the prototype's sample
 * season (season.json, written by proposals/coach-pull-the-road/shots.mjs).
 *
 * The season: a goal-directed plan, template `gran-fondo`, start Monday 2026-12-21,
 * goal Sunday 2027-04-18, 17 weeks of which the last has 6 days (the plan's weeks end
 * the day before the goal, so the goal's own day is in no week), the same minutes,
 * days and statuses as the prototype, `goalAssessment.required.weeklyMinutes` 540,
 * and one recording per done day. The clock sits at 2027-02-04 12:00 UTC, the
 * Thursday of week 7 with a hard ride planned (the prototype's default `ride`
 * state); 2027-02-05 is a rest day (the `rest` state).
 *
 * Usage, in this order (the clock script must exist before the first navigation):
 *
 *   await installCoachClock(page);            // or installCoachClock(page, '2027-02-05')
 *   await seedCoachSeason(page);              // opens /coach, seeds, reloads
 *   await expect(page.getByRole('heading', { name: 'Gran fondo' })).toBeVisible();
 *
 * No wellness rows are seeded: the prototype starts without a check-in, and the
 * `feel`/`note` states save one through the form. Seed `analysis.wellness` directly
 * (see e2e/goal-warnings.spec.ts) when a test needs a saved check-in.
 *
 * Recordings are stamped 12:00 UTC on their day. The activity calendar buckets them
 * by the browser's local day, so run these tests in a UTC timezone (Playwright
 * `timezoneId: 'UTC'`) for the recordings to land on their plan days.
 */

/** One session of the prototype's sample season, as its table carries it. */
type SeasonSession = readonly [
	/** Calendar day, YYYY-MM-DD. */
	date: string,
	/** The prototype's day kind; the app re-derives it from intensity and the LONG rule. */
	kind: 'easy' | 'hard' | 'long',
	/** The prototype's status word. */
	status: 'done' | 'planned' | 'missed',
	/** Planned minutes. */
	minutes: number,
	/** Ridden minutes of a done day, null otherwise. */
	ridden: number | null,
	/** The prototype's load: the recording's TSS when done, else the estimated TSS. */
	load: number
];

type SeasonWeek = {
	phase: Phase;
	/** Planned minutes of the week, the sum of its sessions. */
	minutes: number;
	sessions: readonly SeasonSession[];
};

/**
 * The prototype's sample season, transcribed from season.json: 17 weeks from
 * 2026-12-21, training on Tuesday, Thursday, Saturday and Sunday. Week 7 is the
 * current week at the fixture's clock; its Thursday session is still planned.
 */
const SEASON_WEEKS: readonly SeasonWeek[] = [
	{
		phase: 'base',
		minutes: 235,
		sessions: [
			['2026-12-22', 'easy', 'done', 40, 36, 28],
			['2026-12-24', 'hard', 'done', 50, 55, 51],
			['2026-12-26', 'long', 'done', 105, 108, 79],
			['2026-12-27', 'easy', 'done', 40, 36, 28]
		]
	},
	{
		phase: 'base',
		minutes: 255,
		sessions: [
			['2026-12-29', 'easy', 'done', 45, 45, 32],
			['2026-12-31', 'hard', 'done', 55, 53, 56],
			['2027-01-02', 'long', 'done', 110, 106, 83],
			['2027-01-03', 'easy', 'done', 45, 45, 32]
		]
	},
	{
		phase: 'base',
		minutes: 265,
		sessions: [
			['2027-01-05', 'easy', 'done', 45, 50, 32],
			['2027-01-07', 'hard', 'missed', 60, null, 61],
			['2027-01-09', 'long', 'done', 115, 115, 86],
			['2027-01-10', 'easy', 'done', 45, 50, 32]
		]
	},
	{
		phase: 'base',
		minutes: 195,
		sessions: [
			['2027-01-12', 'easy', 'done', 35, 33, 25],
			['2027-01-14', 'easy', 'done', 40, 36, 28],
			['2027-01-16', 'long', 'done', 85, 90, 64],
			['2027-01-17', 'easy', 'done', 35, 33, 25]
		]
	},
	{
		phase: 'base',
		minutes: 295,
		sessions: [
			['2027-01-19', 'easy', 'done', 50, 53, 36],
			['2027-01-21', 'hard', 'done', 65, 65, 66],
			['2027-01-23', 'long', 'done', 130, 128, 98],
			['2027-01-24', 'easy', 'done', 50, 53, 36]
		]
	},
	{
		phase: 'base',
		minutes: 320,
		sessions: [
			['2027-01-26', 'easy', 'done', 55, 51, 39],
			['2027-01-28', 'hard', 'done', 70, 75, 71],
			['2027-01-30', 'long', 'done', 140, 143, 105],
			['2027-01-31', 'easy', 'done', 55, 51, 39]
		]
	},
	{
		phase: 'base',
		minutes: 345,
		sessions: [
			['2027-02-02', 'easy', 'done', 60, 60, 43],
			['2027-02-04', 'hard', 'planned', 75, null, 77],
			['2027-02-06', 'long', 'planned', 150, null, 113],
			['2027-02-07', 'easy', 'planned', 60, null, 43]
		]
	},
	{
		phase: 'base',
		minutes: 235,
		sessions: [
			['2027-02-09', 'easy', 'planned', 40, null, 28],
			['2027-02-11', 'easy', 'planned', 50, null, 36],
			['2027-02-13', 'long', 'planned', 105, null, 79],
			['2027-02-14', 'easy', 'planned', 40, null, 28]
		]
	},
	{
		phase: 'build',
		minutes: 370,
		sessions: [
			['2027-02-16', 'easy', 'planned', 65, null, 46],
			['2027-02-18', 'hard', 'planned', 80, null, 82],
			['2027-02-20', 'long', 'planned', 160, null, 120],
			['2027-02-21', 'easy', 'planned', 65, null, 46]
		]
	},
	{
		phase: 'build',
		minutes: 395,
		sessions: [
			['2027-02-23', 'easy', 'planned', 70, null, 50],
			['2027-02-25', 'hard', 'planned', 85, null, 87],
			['2027-02-27', 'long', 'planned', 170, null, 128],
			['2027-02-28', 'easy', 'planned', 70, null, 50]
		]
	},
	{
		phase: 'build',
		minutes: 410,
		sessions: [
			['2027-03-02', 'easy', 'planned', 70, null, 50],
			['2027-03-04', 'hard', 'planned', 90, null, 92],
			['2027-03-06', 'long', 'planned', 180, null, 135],
			['2027-03-07', 'easy', 'planned', 70, null, 50]
		]
	},
	{
		phase: 'build',
		minutes: 290,
		sessions: [
			['2027-03-09', 'easy', 'planned', 50, null, 36],
			['2027-03-11', 'easy', 'planned', 65, null, 46],
			['2027-03-13', 'long', 'planned', 125, null, 94],
			['2027-03-14', 'easy', 'planned', 50, null, 36]
		]
	},
	{
		phase: 'build',
		minutes: 430,
		sessions: [
			['2027-03-16', 'easy', 'planned', 75, null, 53],
			['2027-03-18', 'hard', 'planned', 95, null, 97],
			['2027-03-20', 'long', 'planned', 185, null, 139],
			['2027-03-21', 'easy', 'planned', 75, null, 53]
		]
	},
	{
		phase: 'peak',
		minutes: 455,
		sessions: [
			['2027-03-23', 'easy', 'planned', 80, null, 57],
			['2027-03-25', 'hard', 'planned', 100, null, 102],
			['2027-03-27', 'long', 'planned', 195, null, 146],
			['2027-03-28', 'easy', 'planned', 80, null, 57]
		]
	},
	{
		phase: 'peak',
		minutes: 460,
		sessions: [
			['2027-03-30', 'easy', 'planned', 80, null, 57],
			['2027-04-01', 'hard', 'planned', 100, null, 102],
			['2027-04-03', 'long', 'planned', 200, null, 150],
			['2027-04-04', 'easy', 'planned', 80, null, 57]
		]
	},
	{
		phase: 'taper',
		minutes: 325,
		sessions: [
			['2027-04-06', 'easy', 'planned', 55, null, 39],
			['2027-04-08', 'hard', 'planned', 70, null, 71],
			['2027-04-10', 'long', 'planned', 145, null, 109],
			['2027-04-11', 'easy', 'planned', 55, null, 39]
		]
	},
	{
		phase: 'taper',
		minutes: 135,
		sessions: [
			['2027-04-13', 'easy', 'planned', 30, null, 21],
			['2027-04-15', 'hard', 'planned', 35, null, 36],
			['2027-04-17', 'long', 'planned', 70, null, 53]
		]
	}
];

/**
 * Real workout catalog IDs (static/workouts/index.json.gz) per kind and planned
 * minutes, so the page reads real titles and effort shapes. Hard sessions take a
 * sweet-spot workout, easy and long sessions an endurance one, each of the same
 * duration where the catalog has one; five long sessions use the nearest duration
 * (115, 125, 145, 185 and 200 minutes have no exact endurance match).
 */
const WORKOUT_IDS: Readonly<Record<string, string>> = {
	'easy:30': 'library:endurance_steady_64pct_30min',
	'easy:35': 'library:endurance_steady_65pct_35min',
	'easy:40': 'library:endurance_steady_65pct_40min',
	'easy:45': 'library:endurance_steady_59pct_45min',
	'easy:50': 'library:endurance_steady_65pct_50min',
	'easy:55': 'library:endurance_steady_57pct_55min',
	'easy:60': 'library:endurance_steady_62pct_60min',
	'easy:65': 'library:endurance_steady_62pct_65min',
	'easy:70': 'library:endurance_steady_57pct_70min',
	'easy:75': 'library:endurance_steady_62pct_75min',
	'easy:80': 'library:endurance_steady_62pct_80min',
	'hard:35': 'library:sweet_spot_1x16min_93pct_35min',
	'hard:50': 'library:sweet_spot_2x12min-4min_90pct_50min',
	'hard:55': 'library:sweet_spot_2x12min-4min_90pct_55min',
	'hard:60': 'library:sweet_spot_1x30min_88pct_60min',
	'hard:65': 'library:sweet_spot_2x15min-5min_90pct_65min',
	'hard:70': 'library:sweet_spot_19x2min_90pct_70min',
	'hard:75': 'library:sweet_spot_2x20min-5min_90pct_75min',
	'hard:80': 'library:sweet_spot_2x20min-5min_88pct_80min',
	'hard:85': 'library:sweet_spot_2x25min-5min_90pct_85min',
	'hard:90': 'library:sweet_spot_2x30min-3min_90pct_90min',
	'hard:95': 'library:sweet_spot_2x30min-5min_90pct_95min',
	'hard:100': 'library:sweet_spot_3x20min-5min_90pct_100min',
	'long:70': 'library:endurance_steady_57pct_70min',
	'long:85': 'library:endurance_steady_61pct_85min',
	'long:105': 'library:endurance_steady_62pct_105min',
	'long:110': 'library:endurance_steady_62pct_110min',
	'long:115': 'library:endurance_steady_62pct_110min',
	'long:125': 'library:endurance_steady_62pct_120min',
	'long:130': 'library:endurance_steady_62pct_130min',
	'long:140': 'library:endurance_steady_62pct_140min',
	'long:145': 'library:endurance_steady_62pct_140min',
	'long:150': 'library:endurance_steady_62pct_150min',
	'long:160': 'library:endurance_steady_62pct_160min',
	'long:170': 'library:endurance_steady_62pct_170min',
	'long:180': 'library:endurance_steady_62pct_180min',
	'long:185': 'library:endurance_steady_62pct_180min',
	'long:195': 'library:endurance_steady_62pct_195min',
	'long:200': 'library:endurance_steady_62pct_195min'
};

const DAY_MS = 86_400_000;
/** The plan's first day, a Monday; its weeks are seven-day blocks from here. */
const START_DATE = '2026-12-21';
/** The goal's own day, in no week. */
const GOAL_DATE = '2027-04-18';
/** The fixture's clock day: the Thursday of week 7. */
const CLOCK_DAY = '2027-02-04';

const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const shiftDay = (day: string, days: number) =>
	toDay(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS);

const STATUS: Readonly<Record<SeasonSession[2], PlannedSession['status']>> = {
	done: 'completed',
	planned: 'planned',
	missed: 'missed'
};

/** The recording ID that closes the done session of a day. */
const recordingId = (date: string) => `recording-${date}`;

/** The goal assessment the plan was generated from: the gran-fondo template's
 * required capacity (540 weekly minutes) against what history demonstrates. */
const GOAL_ASSESSMENT: GoalAssessment = {
	required: {
		weeklyMinutes: 540,
		longestSessionMinutes: 240,
		intensityMinutes: 108,
		loadByMethod: []
	},
	demonstrated: {
		weeklyMinutes: 320,
		longestSessionMinutes: 143,
		intensityMinutes: 75,
		loadByMethod: []
	},
	projectedSchedule: {
		weeklyMinutes: 460,
		longestSessionMinutes: 200,
		intensityMinutes: 100,
		loadByMethod: []
	},
	gaps: [
		{ field: 'weeklyMinutes', required: 540, demonstrated: 320, projected: 460 },
		{ field: 'longestSessionMinutes', required: 240, demonstrated: 143, projected: 200 }
	],
	status: 'behind',
	confidence: 'medium',
	assumptions: []
};

/** Build the plan and its recordings from the season table, once at module load. */
function buildSeason(): { plan: Plan; recordings: Recording[] } {
	const start = Date.parse(`${START_DATE}T00:00:00Z`);
	// The plan's weeks end the day before the goal, so the last one is shorter.
	const lastEnd = shiftDay(GOAL_DATE, -1);
	const recordings: Recording[] = [];
	const weeks: PlanWeek[] = SEASON_WEEKS.map((row, index) => {
		const startDate = toDay(start + index * 7 * DAY_MS);
		const naturalEnd = toDay(start + (index * 7 + 6) * DAY_MS);
		const endDate = naturalEnd < lastEnd ? naturalEnd : lastEnd;
		const sessions: PlannedSession[] = row.sessions.map(
			([date, kind, status, minutes, ridden, load]) => {
				const id = `coach-season-${date}`;
				if (status === 'done' && ridden !== null) {
					recordings.push({
						id: recordingId(date),
						sport: 'ride',
						loadMethod: 'powerTSS',
						recordedAt: Date.parse(`${date}T12:00:00Z`),
						durationMinutes: ridden,
						tss: load,
						plannedSessionId: id
					});
				}
				return {
					id,
					date,
					status: STATUS[status],
					phase: row.phase,
					sport: 'ride',
					loadMethod: 'powerTSS',
					workoutId: WORKOUT_IDS[`${kind}:${minutes}`],
					minutes,
					intensity: kind === 'hard' ? 'hard' : 'easy',
					estimatedTss: load,
					appliedRules: [],
					...(status === 'done'
						? { completedBy: { recordingId: recordingId(date), match: 'linked' as const } }
						: {})
				};
			}
		);
		return {
			id: `coach-season-week-${index + 1}`,
			startDate,
			endDate,
			phase: row.phase,
			targetMinutes: row.minutes,
			scheduledMinutes: row.minutes,
			targetTss: null,
			scheduledTss: null,
			rampRate: 0,
			sessions,
			appliedRules: []
		};
	});
	const plan: Plan = {
		id: 'coach-season',
		goal: { id: 'coach-season-goal', name: 'Gran fondo', date: GOAL_DATE, priority: 'A' },
		startDate: START_DATE,
		generatedAt: Date.parse('2026-12-20T12:00:00Z'),
		revision: 1,
		phase: 'base',
		periodization: 'linear',
		availability: [],
		polarizationTargets: null,
		// Supported and fresh at the fixture's clock, so today's hard ride is
		// recommended instead of withheld: the last ride was 2027-02-02.
		evidence: {
			sport: 'ride',
			loadMethod: 'powerTSS',
			asOf: CLOCK_DAY,
			sufficiency: 'supported',
			ftpWatts: 250,
			recentWeeklyMinutes: 320,
			recentWeeklyTss: 254,
			longestSessionMinutes: 143
		},
		confidence: 'medium',
		weeks,
		workoutIds: [...new Set(weeks.flatMap((week) => week.sessions.map((s) => s.workoutId)))].sort(),
		appliedRules: [],
		planningMode: 'goal-directed',
		dateFrame: 'local',
		timeZone: 'UTC',
		goalRequirements: { sport: 'ride' },
		goalDays: [
			{ weekday: 2, sport: 'ride' },
			{ weekday: 4, sport: 'ride' },
			{ weekday: 6, sport: 'ride' },
			{ weekday: 0, sport: 'ride' }
		],
		goalTemplateId: 'gran-fondo',
		goalAssessment: GOAL_ASSESSMENT
	};
	return { plan, recordings };
}

const built = buildSeason();

/**
 * The seeded plan: a goal-directed `gran-fondo` plan of 17 weeks from 2026-12-21
 * to the goal on 2027-04-18 (the last week 6 days, ending 2027-04-17), with the
 * prototype's minutes, days and statuses and `goalAssessment.required.weeklyMinutes`
 * 540. Done sessions carry `completedBy` pointing at their recording.
 */
export const SEASON: Plan = built.plan;

/** One recording per done day, matching the sessions' `completedBy.recordingId`. */
export const SEASON_RECORDINGS: readonly Recording[] = built.recordings;

/** The audit entry written beside the plan, as its generation left it. */
export const SEASON_AUDIT = {
	id: 'coach-season-generated',
	planId: SEASON.id,
	at: SEASON.generatedAt,
	kind: 'plan-generated',
	confidence: SEASON.confidence,
	explanation: 'Seeded goal plan: the prototype sample season for the Pull the road fixture.',
	appliedRules: []
} as const;

/**
 * Fake the app's clock to 12:00 UTC on `day` — 2027-02-04 by default, the Thursday
 * of week 7 with a hard ride planned; pass '2027-02-05' for the rest-day state.
 * The app's ClockPort reads `Date.now` on each call, so faking it moves today's
 * decision. Call before any `page.goto`: `addInitScript` applies to every later
 * navigation. As in the existing specs, only `Date.now` is faked; `new Date()`
 * keeps the real time.
 */
export async function installCoachClock(page: Page, day: string = CLOCK_DAY): Promise<void> {
	await page.addInitScript((d: string) => {
		Date.now = () => Date.parse(`${d}T12:00:00Z`);
	}, day);
}

/**
 * Seed the coach season into the page's IndexedDB `tmw` database: the plan in
 * `coaching.plan`, its generation entry in `coaching.audit` and one recording per
 * done day in `analysis.recordings`, then reload so the coach page renders the
 * road from real data. Opens /coach first and waits until the app has created and
 * migrated the database (the stores only exist after its migrations run).
 * Call `installCoachClock` before this so the reloaded page sees the fake clock.
 * Another plan or other recordings take the season's place, and `rows` go into any
 * other store beside them.
 */
export async function seedCoachSeason(
	page: Page,
	{
		plan = SEASON,
		recordings = SEASON_RECORDINGS,
		rows = {}
	}: {
		plan?: Plan;
		recordings?: readonly Recording[];
		rows?: Readonly<Record<string, readonly unknown[]>>;
	} = {}
): Promise<void> {
	await page.goto('/coach');
	// Wait until the app has finished booting and migrating. Never open the database
	// before that: an early open triggers onupgradeneeded and blocks or poisons the
	// app's own migration ("No data stores are available for a snapshot"). The empty
	// state's heading only renders after the first read, which runs after migrations;
	// the road means a plan already exists.
	await page
		.getByRole('heading', { name: 'New plan' })
		.or(page.locator('.pull'))
		.first()
		// Booting and migrating takes longer than 30 s when several cold browsers share one
		// dev server on a loaded machine; the same budget as history-reads' analysis poll.
		.waitFor({ timeout: 120_000 });
	// The app migrates the database on boot, possibly version by version: retry the
	// seed until every store it writes exists, instead of racing the migrations.
	let lastError: unknown = null;
	for (let attempt = 0; attempt < 40; attempt++) {
		try {
			await page.evaluate(
				async ({ plan, audit, recordings, rows }) => {
					const request = indexedDB.open('tmw');
					const db = await new Promise<IDBDatabase>((resolve, reject) => {
						request.onsuccess = () => resolve(request.result);
						request.onerror = () => reject(request.error);
					});
					const tx = db.transaction(
						['coaching.plan', 'coaching.audit', 'analysis.recordings', ...Object.keys(rows)],
						'readwrite'
					);
					tx.objectStore('coaching.plan').put(plan);
					tx.objectStore('coaching.audit').put(audit);
					const store = tx.objectStore('analysis.recordings');
					for (const recording of recordings) store.put(recording);
					for (const [name, values] of Object.entries(rows))
						for (const value of values) tx.objectStore(name).put(value);
					await new Promise<void>((resolve, reject) => {
						tx.oncomplete = () => resolve();
						tx.onerror = () => reject(tx.error);
						tx.onabort = () => reject(tx.error);
					});
					db.close();
				},
				{ plan, audit: SEASON_AUDIT, recordings, rows }
			);
			await page.reload();
			return;
		} catch (error) {
			lastError = error;
			await page.waitForTimeout(250);
		}
	}
	throw lastError;
}
