<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application, bus } from '$lib/composition';
	import { defaultSport } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		activitySize,
		dayTarget,
		goalWhen,
		homeToday,
		homeWeek,
		lastActivity,
		weekTime,
		whenWord,
		type HomeAction
	} from '$lib/contexts/app-shell/application/queries/home';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import HomePanel from '$lib/contexts/app-shell/ui/home/HomePanel.svelte';
	import HomeTiles from '$lib/contexts/app-shell/ui/home/HomeTiles.svelte';
	import {
		localDay,
		type ActivityListItemDto
	} from '$lib/contexts/analysis/application/queries/activity-calendar';
	import type { Land } from '$lib/contexts/analysis/application/queries/activity-streams';
	import type { PmcPoint } from '$lib/contexts/analysis/application/queries/progress';
	import RideTile from '$lib/contexts/analysis/ui/activity/RideTile.svelte';
	import FormTile from '$lib/contexts/analysis/ui/athlete/FormTile.svelte';
	import {
		dayNote,
		warningsOfToday,
		type CoachDay
	} from '$lib/contexts/coaching/application/queries/coach-day';
	import type { GoalWarningsDto } from '$lib/contexts/coaching/application/queries/goal-warnings';
	import type { CoachNote } from '$lib/contexts/coaching/application/queries/coach-note';
	import type { RoadDay } from '$lib/contexts/coaching/application/queries/coach-road';
	import {
		shiftDay,
		type PlanCalendarWeek
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import PosterTile from '$lib/contexts/coaching/ui/posters/PosterTile.svelte';
	import { planArt } from '$lib/contexts/coaching/ui/posters/poster';
	import UnrecordedSheet from '$lib/contexts/coaching/ui/road/UnrecordedSheet.svelte';
	import WeekStrip from '$lib/contexts/coaching/ui/road/WeekStrip.svelte';
	import type { LibraryPreset } from '$lib/contexts/workouts/application/dto';
	import EffortPicks from '$lib/contexts/workouts/ui/library/EffortPicks.svelte';
	import TodayTile from '$lib/contexts/workouts/ui/library/TodayTile.svelte';
	import type { RidePicture } from './activity/route-picture';

	/**
	 * Home: what is there for me today, in five tiles that are each another page's own picture.
	 * It asks nothing of the network, and saves only the coach's check of the day, as Coach does.
	 * Every tile is read and fails alone.
	 */
	type App = Awaited<ReturnType<typeof application>>;
	type GuardrailWarning = GoalWarningsDto['warnings'][number];
	/** A tile's read: undefined while it runs, null when it failed. */
	type Read<T> = T | null | undefined;
	/** The coach's day and its note; `day` is null without a plan. */
	type Plan = Readonly<{
		day: CoachDay | null;
		note: CoachNote | null;
		art: ReturnType<typeof planArt>;
	}>;

	let now = $state(localDay(Date.now()));
	let plan = $state.raw<Read<Plan>>();
	let calendarWeek = $state.raw<Read<PlanCalendarWeek>>();
	let activities = $state.raw<Read<readonly ActivityListItemDto[]>>();
	let load = $state.raw<Read<readonly PmcPoint[]>>();
	/** The last ride's route; null when it has none. */
	let route = $state.raw<Read<RidePicture>>();
	let land = $state.raw<Land | null>(null);
	let launchError = $state('');
	/** What could not be read, by tile. */
	let failures = $state.raw<Readonly<Record<string, string>>>({});
	let unrecorded = $state.raw<RoadDay | null>(null);

	const lastRide = $derived(activities && lastActivity(activities));
	const first = $derived(plan?.day === null && !!activities && !lastRide);
	const card = $derived(
		plan && (plan.day || activities) ? homeToday({ ...plan, last: lastRide ?? null }) : null
	);
	/** Today needs the plan, and without one the last activity too. */
	const cardFailed = $derived(plan === null || (plan?.day === null && activities === null));
	const days = $derived(
		plan && calendarWeek ? homeWeek(calendarWeek, plan.day?.road ?? null) : null
	);
	const loading = $derived(
		[plan, calendarWeek, activities, load].some((read) => read === undefined)
	);
	const alerts = $derived([launchError, ...Object.values(failures)].filter(Boolean).join(' '));

	function fail(tile: string, message: string) {
		failures = { ...failures, [tile]: message };
		return null;
	}
	/** One read: its value, or null with its cause above the tiles. */
	async function read<T>(tile: string, what: string, work: () => Promise<Result<T>>) {
		let result: Result<T>;
		try {
			result = await work();
		} catch (cause) {
			result = { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
		}
		if (!result.ok) return fail(tile, `Couldn't read ${what}. ${result.error}`);
		if (tile in failures)
			failures = Object.fromEntries(Object.entries(failures).filter(([name]) => name !== tile));
		return result.value;
	}

	/**
	 * The warnings of today for a goal plan. The first page opened on a day runs the coach's check,
	 * because Start here skips the coach page; it is recorded once per plan revision and day.
	 */
	async function readWarnings(
		app: App,
		overview: CoachDay['overview']
	): Promise<Result<readonly GuardrailWarning[]>> {
		const { id, revision, planningMode } = overview.plan;
		if (planningMode !== 'goal-directed') return { ok: true, value: [] };
		const saved = await app.readGoalWarnings(id, revision);
		if (!saved.ok) return saved;
		const known = warningsOfToday(overview, saved.value);
		if (known) return { ok: true, value: known };
		const checked = await app.evaluateGoalWarnings(id);
		return checked.ok ? { ok: true, value: checked.value?.warnings ?? [] } : checked;
	}

	/** The coach's card with its warnings; a check that cannot be read says so on the tile. */
	async function readPlan(app: App): Promise<Result<Plan>> {
		const overview = await app.coachOverview();
		if (!overview.ok) return overview;
		const art = planArt(
			app.goalTemplates(),
			overview.value?.plan ?? { planningMode: 'goal-directed' }
		);
		if (!overview.value) return { ok: true, value: { day: null, note: null, art } };
		const [day, inputs, warnings] = await Promise.all([
			app.coachRoad(overview.value),
			app.readAthleteInputs(),
			readWarnings(app, overview.value)
		]);
		if (!day.ok) return day;
		const note = dayNote(day.value, {
			checkIn: inputs.ok ? inputs.value.wellness : null,
			goalWarnings: warnings.ok ? warnings.value : [],
			checksFailed: !inputs.ok || !warnings.ok,
			launchError: ''
		});
		return { ok: true, value: { day: day.value, note, art } };
	}

	/** The week with today in it. A plan can count its days in another time zone, so ask around it. */
	async function readWeek(app: App): Promise<Result<PlanCalendarWeek>> {
		const calendar = await app.planCalendar(shiftDay(now, -1), shiftDay(now, 1));
		if (!calendar.ok) return calendar;
		const current = calendar.value.weeks.find((item) => item.days.some((day) => day.today));
		return current
			? { ok: true, value: current }
			: { ok: false, error: 'This week is not in the calendar.' };
	}

	async function readForm(app: App): Promise<Result<readonly PmcPoint[]>> {
		const progress = await app.combinedProgress();
		return progress.ok ? { ok: true, value: progress.value.pmc[0]?.days ?? [] } : progress;
	}

	let routeOf = '';
	/** The last ride's route, then the land around it. Only after everything else is on screen. */
	async function readRoute(id: string, active: () => boolean) {
		if (routeOf === id) return;
		routeOf = id;
		route = undefined;
		land = null;
		const pictures = await import('./activity/route-picture');
		const found = await read('last', 'your last ride', () => pictures.loadRoute(id));
		if (!active() || routeOf !== id) return;
		route = found;
		if (!found) return;
		// Decoration: without it the route stands on plain ground.
		const made = await pictures.loadLand(found).catch(() => null);
		if (active() && routeOf === id) land = made;
	}

	onMount(() => {
		setBleed(true);
		let active = true;
		// One read at a time; a change during a read asks for one more, so the last read wins.
		let reading = false;
		let again = false;
		const refresh = async () => {
			again = true;
			if (reading) return;
			reading = true;
			while (active && again) {
				again = false;
				now = localDay(Date.now());
				try {
					const app = await application();
					const reads = await Promise.all([
						read('plan', 'your plan', () => readPlan(app)),
						read('week', 'your week', () => readWeek(app)),
						read('activities', 'your activities', () => app.activities())
					]);
					if (!active) return;
					[plan, calendarWeek, activities] = reads;
					const days = await read('form', 'your form', () => readForm(app));
					if (!active) return;
					load = days;
				} catch (cause) {
					if (!active) return;
					fail('app', `Couldn't open your data. ${String(cause)}`);
					plan = calendarWeek = activities = load = null;
				}
				if (!again && lastRide) await readRoute(lastRide.id, () => active);
			}
			reading = false;
		};
		void refresh();
		const changed = () => void refresh();
		const onNewDay = () => {
			if (document.visibilityState === 'visible' && localDay(Date.now()) !== now) changed();
		};
		document.addEventListener('visibilitychange', onNewDay);
		const stops = [
			bus.on('SessionSaved', changed),
			bus.on('SessionReviewed', changed),
			bus.on('AnalysisQueueDrained', changed),
			bus.on('PlanAdapted', changed),
			bus.on('PlanEvidenceRefreshed', changed),
			bus.on('PlanReplanned', changed),
			bus.on('PlanRevised', changed),
			bus.on('GoalWarningsEvaluated', changed)
		];
		return () => {
			active = false;
			setBleed(false);
			document.removeEventListener('visibilitychange', onNewDay);
			for (const stop of stops) stop();
		};
	});

	async function open(where: () => Promise<void>) {
		launchError = '';
		try {
			await where();
		} catch (cause) {
			launchError = `Couldn't open that page. Try again. ${String(cause)}`;
		}
	}
	const openLibrary = (library: LibraryPreset) =>
		open(() => goto(resolve('/library'), { state: { library } }));

	/** A tile's button as it goes. */
	const go = (action: HomeAction) =>
		open(() => {
			switch (action.kind) {
				case 'start': {
					const { planId, plannedSessionId } = action;
					return goto(resolve('/player'), {
						state: { plannedSession: { planId, plannedSessionId } }
					});
				}
				case 'ride':
					return goto(resolve('/player'), { state: { sport: action.sport } });
				case 'activity':
					return goto(resolve('/activity/[id]', { id: action.id }));
				case 'library':
					return goto(resolve('/library'), { state: { library: action.preset } });
				case 'coach':
					return goto(resolve('/coach'));
			}
		});
	const button = (action: HomeAction | null) =>
		action && {
			label: action.label,
			play: action.kind === 'start' || action.kind === 'ride',
			go: () => void go(action)
		};

	function openDay(index: number) {
		const day = days![index]!;
		const target = dayTarget(day, calendarWeek!.days[index]!);
		if (target.kind === 'ask') {
			unrecorded = day;
			return;
		}
		void open(() => {
			switch (target.kind) {
				case 'activity':
					return goto(resolve('/activity/[id]', { id: target.id }));
				case 'workout':
					return goto(resolve('/workout/[id]', { id: target.id }));
				case 'coach':
					return goto(resolve('/coach'));
				default:
					return goto(resolve('/calendar'));
			}
		});
	}
</script>

{#if !card}<h1 class="visually-hidden">Today</h1>{/if}
{#if loading}<p class="visually-hidden" role="status">Loading…</p>{/if}
{#if alerts}<p class="alert" role="alert">{alerts}</p>{/if}

<HomeTiles {first}>
	{#snippet today(wide)}
		{#if card}
			<TodayTile
				kicker={card.kicker}
				title={card.title}
				line={card.line}
				warning={card.warning}
				feel={card.scene.id}
				road={card.scene.road}
				{wide}
				main={button(card.main)}
				quiet={button(card.quiet)}
			/>
		{:else}
			<HomePanel failed={cardFailed} />
		{/if}
	{/snippet}

	{#snippet week()}
		{#if first}
			<HomePanel title="Workouts">
				<EffortPicks
					pick={(feel) => void openLibrary({ sport: defaultSport, feel, minutes: 60 })}
				/>
			</HomePanel>
		{:else if days && calendarWeek}
			<HomePanel title="This week" href={resolve('/calendar')} side={weekTime(calendarWeek)}>
				<WeekStrip {days} label="This week" planned={!!plan?.day} ontap={openDay} />
			</HomePanel>
		{:else}
			<HomePanel title="This week" failed={plan === null || calendarWeek === null} />
		{/if}
	{/snippet}

	{#snippet form()}
		{#if load === undefined}
			<HomePanel />
		{:else}
			<FormTile
				days={load}
				world={lastRide?.sport === 'run' ? 'run' : 'ride'}
				href={resolve('/athlete')}
				importHref={resolve('/settings#import')}
			/>
		{/if}
	{/snippet}

	{#snippet goal()}
		{#if !plan}
			<HomePanel failed={plan === null} />
		{:else if plan.day}
			{@const goal = plan.day.road.goal}
			<PosterTile
				art={plan.art}
				name={goal.name}
				note={goalWhen(goal.date, plan.day.overview.decision.date)}
				href={resolve('/coach')}
			/>
		{:else}
			<PosterTile art={plan.art} name="Got a goal?" note="Make a plan" href={resolve('/coach')} />
		{/if}
	{/snippet}

	{#snippet last()}
		{#if lastRide}
			<RideTile
				href={resolve('/activity/[id]', { id: lastRide.id })}
				when={whenWord(localDay(lastRide.recordedAt!), now)}
				size={activitySize(lastRide)}
				sport={lastRide.sport}
				sportLabel={lastRide.sportLabel}
				{route}
				{land}
			/>
		{:else}
			<HomePanel failed={activities === null} />
		{/if}
	{/snippet}
</HomeTiles>

<UnrecordedSheet
	bind:day={unrecorded}
	onimport={() => void open(() => goto(resolve('/settings#import')))}
	onmissed={plan?.day?.overview.plan.planningMode === 'goal-directed'
		? undefined
		: () => void open(() => goto(resolve('/coach'), { state: { coachSheet: 'missed' } }))}
/>

<style>
	.alert {
		margin: 0.75rem 1rem 0;
	}
</style>
