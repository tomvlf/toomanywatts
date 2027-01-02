<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import TypedSwimSheet from '$lib/contexts/analysis/ui/TypedSwimSheet.svelte';
	import { application, bus } from '$lib/composition';
	import type { HomePerson } from '$lib/ui/art/home.js';
	import { calendarDayDiff } from '$lib/shared-kernel/calendar-core';
	import { sportName } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		dayTarget,
		homeWeek,
		lastActivity,
		type HomeAction
	} from '$lib/contexts/app-shell/application/queries/home';
	import {
		activitySize,
		goalWhen,
		homeToday,
		targetOf,
		whenWord
	} from '$lib/contexts/app-shell/ui/home/home-words';
	import { messages } from '$lib/contexts/app-shell/ui/messages';
	import {
		dayButtons,
		dayView,
		landOf,
		todayView,
		type DayButton
	} from '$lib/contexts/app-shell/ui/home/day-view';
	import DayPicture from '$lib/contexts/app-shell/ui/home/DayPicture.svelte';
	import { hillsOf, type Hills } from '$lib/contexts/app-shell/ui/home/hills';
	import HomeFrame from '$lib/contexts/app-shell/ui/home/HomeFrame.svelte';
	import { overflowWhenNeeded } from '$lib/ui/overflow';
	import {
		localDay,
		type ActivityListItemDto
	} from '$lib/contexts/analysis/application/queries/activity-calendar';
	import type { PmcPoint } from '$lib/contexts/analysis/application/queries/progress';
	import { bottleFill, formShare, formStatus } from '$lib/contexts/analysis/ui/athlete/bottle';
	import type { RoadDay } from '$lib/contexts/coaching/application/queries/coach-road';
	import {
		shiftDay,
		weekTime,
		type PlanCalendarWeek
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import WeekLands from '$lib/contexts/coaching/ui/road/WeekLands.svelte';
	import { plannedWorkoutReader } from '$lib/planned-workout';
	import { readPlan, type App, type TodayPlan } from './today';
	import { onNewDay } from './new-day';
	import { plannedSessionDestination } from './pool/navigation';

	/**
	 * Home: what is there for me today, as one picture, and this week under it. The one thing you move is
	 * the day: tap another one and the rider is there. It asks nothing of the network, and saves only the
	 * coach's check of the day, as Coach does, and a swap that the athlete asks for. Every part is read and
	 * fails alone.
	 */
	/** A read: undefined while it runs, null when it failed. */
	type Read<T> = T | null | undefined;
	/** The change that takes the last one back. */
	type Undo = Parameters<App['changePlanByHand']>[1];

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();

	/** Today. */
	let now = $state(localDay(Date.now()));
	/** The clock, in ms; it moves every minute, for "done at 15:45". */
	let clock = $state(Date.now());
	/** The coach's day and its note; `day` is null without a plan. */
	let plan = $state.raw<Read<TodayPlan>>();
	/** This week. */
	let calendarWeek = $state.raw<Read<PlanCalendarWeek>>();
	/** All activities. */
	let activities = $state.raw<Read<readonly ActivityListItemDto[]>>();
	/** Fitness, fatigue and form of each day. */
	let load = $state.raw<Read<readonly PmcPoint[]>>();
	/** The hills of this week's workouts, by the ID of the workout. */
	let hills = $state.raw<ReadonlyMap<string, Hills>>(new Map());
	/** The names of those workouts. */
	let titles = $state.raw<ReadonlyMap<string, string>>(new Map());
	/** Who is in the picture, as chosen on the Athlete page. */
	let who = $state<HomePerson>('man');
	/** The watts the athlete holds for an hour; null when not known. */
	let ftp = $state<number | null>(null);
	/** The FTP for rowing, in watts; null when not known. */
	let rowFtp = $state<number | null>(null);
	/** The critical swim speed, stored as seconds per kilometre; null when not known. */
	let css = $state<number | null>(null);
	/** The date of the day in the picture; null is today. */
	let chosen = $state<string | null>(null);
	/** The session that can trade places with today's; null while it is asked, and when none can. */
	let swappable = $state<string | null>(null);
	/** Whether a change is being saved. */
	let saving = $state(false);
	/** What just changed, and how to take it back. */
	let changed = $state.raw<Readonly<{ text: string; undo: Undo | null }> | null>(null);
	/** Whether the rider is setting off. */
	let leaving = $state(false);
	/** Why something could not be done, in words. */
	let problem = $state('');
	/** What could not be read, by part. */
	let failures = $state.raw<Readonly<Record<string, string>>>({});

	/** The newest activity. */
	const lastRide = $derived(activities && lastActivity(activities));
	/** Whether the athlete is new: no plan and no activities. */
	const first = $derived(plan?.day === null && !!activities && !lastRide);
	/** The words and buttons of today. */
	const card = $derived(
		plan && (plan.day || activities) ? homeToday({ ...plan, last: lastRide ?? null }) : null
	);
	/** Today needs the plan, and without one the last activity too. */
	const cardFailed = $derived(plan === null || (plan?.day === null && activities === null));
	/** The days of this week. */
	const days = $derived(
		plan && calendarWeek ? homeWeek(calendarWeek, plan.day?.road ?? null) : null
	);
	/** The other day in the picture; null when it shows today. */
	const other = $derived(
		(chosen !== null && days?.find((day) => day.date === chosen && !day.today)) || null
	);
	/** The number of the day in the picture, from Monday 0 to Sunday 6. */
	const at = $derived(other?.d ?? days?.find((day) => day.today)?.d ?? 0);
	/** The workout of today, as the coach offers it, else as it is planned. */
	const todaysWorkout = $derived(
		plan?.day?.overview.decision.session?.workoutId ??
			days?.find((day) => day.today)?.session?.workoutId ??
			null
	);
	/** The workout of the day in the picture. */
	const workout = $derived(other ? (other.session?.workoutId ?? null) : todaysWorkout);
	/** Its hills. */
	const own = $derived((workout && hills.get(workout)) || null);
	/** The picture and its words. */
	const view = $derived(
		other
			? dayView({
					day: other,
					hills: own,
					today: now,
					goal: plan?.day?.road.goal.name ?? null,
					planned: !!plan?.day
				})
			: card && todayView({ card, day: plan?.day ?? null, first, hills: own, now: clock })
	);
	/** The first hard target in the sport's own unit; empty without its threshold. */
	const target = $derived(
		targetOf(view?.look.kind, own?.steps.find(([, part]) => part >= 0.75)?.[1], ftp, css, rowFtp)
	);
	/** The form of the newest day. */
	const today = $derived(load?.at(-1) ?? null);
	/** The goal while it is still to come. */
	const goal = $derived.by(() => {
		const found = plan?.day?.road.goal;
		if (!found || !plan?.day) return null;
		const decision = plan.day.overview.decision.date;
		// Shown while the goal is still ahead: tomorrow or later, never on the day or past it.
		return calendarDayDiff(decision, found.date) >= 1
			? { name: found.name, when: goalWhen(found.date, decision), href: resolve('/coach') }
			: null;
	});
	/** Whether something is still being read. */
	const loading = $derived(
		[plan, calendarWeek, activities, load].some((read) => read === undefined)
	);
	/** Everything that went wrong, in one line. */
	const alerts = $derived([problem, ...Object.values(failures)].filter(Boolean).join(' '));

	/** Notes what went wrong with a part. */
	function fail(part: string, message: string) {
		failures = { ...failures, [part]: message };
		return null;
	}
	/** One read: its value, or null with its cause above the picture. */
	async function read<T>(part: string, what: string, work: () => Promise<Result<T>>) {
		let result: Result<T>;
		try {
			result = await work();
		} catch (cause) {
			result = { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
		}
		if (!result.ok) return fail(part, m.read_fail(what, result.error));
		if (part in failures)
			failures = Object.fromEntries(Object.entries(failures).filter(([name]) => name !== part));
		return result.value;
	}

	/** The week with today in it. A plan can count its days in another time zone, so ask around it. */
	async function readWeek(app: App): Promise<Result<PlanCalendarWeek>> {
		const calendar = await app.planCalendar(shiftDay(now, -1), shiftDay(now, 1));
		if (!calendar.ok) return calendar;
		const current = calendar.value.weeks.find((item) => item.days.some((day) => day.today));
		return current ? { ok: true, value: current } : { ok: false, error: m.week_not_in_calendar };
	}

	/** Reads the form of each day. */
	async function readForm(app: App): Promise<Result<readonly PmcPoint[]>> {
		const progress = await app.combinedProgress();
		return progress.ok ? { ok: true, value: progress.value.pmc[0]?.days ?? [] } : progress;
	}

	/** Reads one workout once; a second visit to a day costs nothing. */
	const readWorkout = plannedWorkoutReader();
	/** The hills of the week. A workout that cannot be read keeps one low hill of its length. */
	async function readHills() {
		const found = (days ?? []).flatMap(({ session }) =>
			session ? [[session.workoutId, session.minutes] as const] : []
		);
		if (todaysWorkout) found.push([todaysWorkout, 60]);
		const read = await Promise.all(
			[...new Map(found)].map(async ([id, minutes]) => {
				const { title, blocks } = await readWorkout(id);
				return { id, title, hills: blocks && hillsOf(blocks, minutes) };
			})
		);
		hills = new Map(read.flatMap((item) => (item.hills ? [[item.id, item.hills] as const] : [])));
		titles = new Map(read.flatMap(({ id, title }) => (title ? [[id, title] as const] : [])));
	}
	/** Who is in the picture, and the threshold for the watts: both only make the picture nicer. */
	async function readAthlete(app: App) {
		const choice = app.bodyChoice.read();
		if (choice.ok && choice.value) who = choice.value;
		const thresholds = await app.readCurrentThresholds('ride');
		if (thresholds.ok) ftp = thresholds.value.thresholds.ftp ?? null;
		const swim = await app.readCurrentThresholds('swim');
		if (swim.ok) css = swim.value.thresholds.paceSeconds ?? null;
		const row = await app.readCurrentThresholds('row');
		if (row.ok) rowFtp = row.value.thresholds.ftp ?? null;
	}

	/** Reads everything again; the page sets it when it opens. */
	let refresh = async () => {};
	onMount(() => {
		let active = true;
		// One read at a time; a change during a read asks for one more, so the last read wins.
		let reading = false;
		let again = false;
		refresh = async () => {
			again = true;
			if (reading) return;
			reading = true;
			while (active && again) {
				again = false;
				clock = Date.now();
				now = localDay(clock);
				try {
					const app = await application();
					const reads = await Promise.all([
						read('plan', m.what_plan, () => readPlan(app)),
						read('week', m.what_week, () => readWeek(app)),
						read('activities', m.what_activities, () => app.activities())
					]);
					if (!active) return;
					[plan, calendarWeek, activities] = reads;
					const form = await read('form', m.what_form, () => readForm(app));
					if (!active) return;
					load = form;
					await Promise.all([readHills(), readAthlete(app)]).catch(() => {});
				} catch (cause) {
					if (!active) return;
					fail('app', m.open_data_fail(String(cause)));
					plan = calendarWeek = activities = load = null;
				}
			}
			reading = false;
		};
		void refresh();
		/** Reads again after something changed. */
		const reread = () => void refresh();
		const minute = setInterval(() => (clock = Date.now()), 60_000);
		const stops = [
			onNewDay(() => {
				chosen = null;
				reread();
			}),
			bus.on('SessionSaved', reread),
			bus.on('SessionReviewed', reread),
			bus.on('TypedSwimRecorded', reread),
			bus.on('AnalysisQueueDrained', reread),
			bus.on('PlanAdapted', reread),
			bus.on('PlanEvidenceRefreshed', reread),
			bus.on('PlanReplanned', reread),
			bus.on('PlanRevised', reread),
			bus.on('GoalWarningsEvaluated', reread)
		];
		return () => {
			active = false;
			clearInterval(minute);
			for (const stop of stops) stop();
		};
	});

	/** Shows a day of this week. */
	function show(index: number) {
		const day = days?.[index];
		if (!day || first) return;
		changed = null;
		problem = '';
		swappable = null;
		chosen = day.today ? null : day.date;
		if (!day.today && day.mark === 'planned') void askSwap(day);
	}
	/** Asks whether the workout of a day can move to today. */
	async function askSwap(day: RoadDay) {
		const planId = plan?.day?.road.planId;
		if (!planId) return;
		try {
			const app = await application();
			// Re-read the current plan: adaptOnOpen regenerates future session IDs
			// when the app has been open for a few seconds, so the ID from the
			// initial render can be stale by the time the athlete taps a day.
			const overview = await app.coachOverview();
			if (!overview.ok || !overview.value) return;
			const current = overview.value.plan.weeks
				.flatMap((w) => w.sessions)
				.find((s) => s.date === day.date && s.status === 'planned');
			if (!current) return;
			const moves = await app.moveDays(planId, current.id);
			if (moves.ok) {
				const free = moves.value.some(({ date }) => date === now);
				// Store the date, not the session ID: adaptOnOpen can regenerate
				// session IDs while the page is open, but dates stay stable.
				if (free && untrack(() => chosen) === day.date) swappable = day.date;
			}
		} catch {
			// The fallback "See the workout" button stays, which always works.
		}
	}
	/** Saves a change of the plan, shows today and says what happened. */
	async function change(what: Undo, words: string, offerUndo = true) {
		const planId = plan?.day?.road.planId;
		if (saving || !planId) return;
		saving = true;
		problem = '';
		try {
			const result = await (await application()).changePlanByHand(planId, what);
			if (!result.ok) {
				problem = result.error;
				return;
			}
			await refresh();
			chosen = null;
			changed = { text: words, undo: offerUndo ? result.value.undo : null };
		} catch (cause) {
			problem = m.save_fail(String(cause));
		} finally {
			saving = false;
		}
	}

	/** Opens another page, and tells when that fails. */
	async function open(where: () => Promise<void>) {
		problem = '';
		try {
			await where();
		} catch (cause) {
			leaving = false;
			problem = m.open_page_fail(String(cause));
		}
	}
	/** Whether the panel to type a swim in is open. */
	let typing = $state(false);
	/** What a button of today does. */
	const go = (action: HomeAction) =>
		open(async () => {
			switch (action.kind) {
				case 'start': {
					const { planId, plannedSessionId } = action;
					const destination = plannedSessionDestination(
						plan?.day?.overview.plan,
						planId,
						plannedSessionId
					);
					const state = { plannedSession: { planId, plannedSessionId } };
					await setOff();
					return destination.kind === 'pool'
						? goto(resolve('/pool/[id]', { id: destination.workoutId }), { state })
						: goto(resolve('/player'), { state });
				}
				case 'ride':
					await setOff();
					return goto(resolve('/player'), { state: { sport: action.sport } });
				case 'type':
					typing = true;
					return;
				case 'activity':
					return goto(resolve('/activity/[id]', { id: action.id }));
				case 'library':
					return goto(resolve('/library'), { state: { library: action.preset } });
				case 'coach':
					return goto(resolve('/coach'));
			}
		});
	/** The rider sets off before the cockpit opens; at once for who asked for less movement. */
	async function setOff() {
		if (first || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		leaving = true;
		await new Promise((done) => setTimeout(done, 480));
	}
	/** The buttons of another day. */
	const buttons = $derived(
		other && calendarWeek
			? dayButtons({
					day: other,
					target: dayTarget(other, calendarWeek.days[other.d]!),
					today: now,
					// swappable holds a date, not a session ID: adaptOnOpen can regenerate
					// session IDs while the page is open, but dates stay stable.
					swaps: swappable === other.date,
					planned: !!plan?.day,
					marks: !!plan?.day && plan.day.overview.plan.planningMode !== 'goal-directed'
				})
			: []
	);
	/** What a button of another day does. */
	function press(button: DayButton) {
		switch (button.kind) {
			case 'today':
				return show(days!.find((day) => day.today)!.d);
			case 'swap': {
				// Re-read the current plan: adaptOnOpen may have regenerated session
				// IDs since the page loaded, so the rendered ID can be stale.
				return void open(async () => {
					const overview = await (await application()).coachOverview();
					if (!overview.ok) throw new Error(overview.error);
					const current = overview.value?.plan.weeks
						.flatMap((w) => w.sessions)
						.find((s) => s.date === other?.date && s.status === 'planned');
					if (!current) return;
					await change({ kind: 'move', sessionId: current.id, to: now }, m.swapped);
				});
			}
			case 'activity':
				return void open(() => goto(resolve('/activity/[id]', { id: button.id })));
			case 'workout':
				return void open(() => goto(resolve('/workout/[id]', { id: button.id })));
			case 'import':
				return void open(() => goto(resolve('/settings#import')));
			case 'missed':
				return void open(() => goto(resolve('/coach'), { state: { coachSheet: 'missed' } }));
			case 'coach':
				return void open(() => goto(resolve('/coach')));
			case 'calendar':
				return void open(() => goto(resolve(`/calendar?day=${other!.date}`)));
		}
	}
</script>

{#if !view}<h1 class="visually-hidden">{m.day_today}</h1>{/if}
{#if loading}<p class="visually-hidden" role="status">{m.loading}</p>{/if}
{#if alerts}<p class="alert" role="alert">{phrase(alerts)}</p>{/if}

<HomeFrame>
	{#snippet picture(foot, wide, free, reportWords)}
		{#if view}
			<DayPicture
				{at}
				{view}
				names={view.look.written && own ? own.names : []}
				{target}
				said={(workout && titles.get(workout)) || ''}
				warning={other ? null : (card?.warning ?? null)}
				{who}
				sport={plan?.day?.road.sport}
				water={today && formShare(today) !== null ? bottleFill(today) : 0.5}
				{goal}
				form={today && formShare(today) !== null
					? { word: formStatus(today).word, href: `${resolve('/time-machine')}#bottles` }
					: null}
				{foot}
				{free}
				{reportWords}
				{wide}
				{leaving}
				onstep={(way) => show(at + way)}
			/>
		{:else if cardFailed}
			<p class="none">--</p>
		{/if}
	{/snippet}

	{#snippet panel()}
		{#if !first}
			<div class="week-scroll" data-overflow="auto" {@attach overflowWhenNeeded}>
				<div class="head">
					<h2><a href={resolve('/calendar')}>{m.this_week}</a></h2>
					{#if calendarWeek}<span>{weekTime(calendarWeek)}</span>{/if}
				</div>
				{#if days}
					<WeekLands
						{days}
						land={(day) => ({
							kind:
								day.mark === 'goal'
									? 'goal'
									: day.session
										? landOf(day.session)
										: day.ridden
											? 'easy'
											: 'rest',
							steps: day.session
								? (hills.get(day.session.workoutId)?.steps ?? [[day.session.minutes, 0.6]])
								: day.ridden
									? [[60, 0.56]]
									: null
						})}
						chosen={at}
						planned={!!plan?.day}
						ontap={show}
					/>
				{:else if plan === null || calendarWeek === null}
					<p>--</p>
				{/if}
			</div>
		{/if}
		{#if other}
			<div class="act">
				{#each buttons as button, i (button.kind)}
					<button
						type="button"
						class={['go', { quiet: i || button.kind === 'today' }]}
						disabled={saving}
						onclick={() => press(button)}
					>
						{button.label}
					</button>
				{/each}
			</div>
		{:else if card?.main || card?.quiet}
			<div class="act">
				{#if card.main}
					<button type="button" class="go" disabled={leaving} onclick={() => void go(card.main!)}>
						{#if card.main.kind === 'start' || card.main.kind === 'ride'}
							<svg
								viewBox="0 0 24 24"
								width="20"
								height="20"
								fill="currentColor"
								aria-hidden="true"
							>
								<path d="M7 4.5v15l12-7.5z" />
							</svg>
						{/if}
						{card.main.label}
					</button>
				{/if}
				{#if card.quiet}
					<button type="button" class="go quiet" onclick={() => void go(card.quiet!)}>
						{card.quiet.label}
					</button>
				{/if}
			</div>
		{/if}
		{#if changed}
			<p class="changed" role="status">
				{changed.text}
				{#if changed.undo}
					<button
						type="button"
						disabled={saving}
						onclick={() => void change(changed!.undo!, m.undone, false)}
					>
						{m.undo}
					</button>
				{/if}
			</p>
		{/if}
		{#if first}
			<div class="rows">
				<a href={resolve('/coach')}><span>{m.goal_word}</span><b>{m.make_plan}</b></a>
				<a href={resolve('/settings#import')}><span>{m.old_rides}</span><b>{m.add_them}</b></a>
			</div>
		{:else if lastRide}
			<div class="rows more">
				<a href={resolve('/activity/[id]', { id: lastRide.id })}>
					<span>{m.last_sport(sportName(lastRide.sport, lastRide.sportLabel))}</span>
					<b>{whenWord(localDay(lastRide.recordedAt!), now)}, {activitySize(lastRide)}</b>
				</a>
				{#if goal}
					<a href={resolve('/coach')}><span>{goal.name}</span><b>{goal.when}</b></a>
				{:else if plan && !plan.day}
					<a href={resolve('/coach')}><span>{m.goal_word}</span><b>{m.make_plan}</b></a>
				{/if}
			</div>
		{/if}
	{/snippet}
</HomeFrame>
<TypedSwimSheet bind:open={typing} asksWhen onsaved={() => void refresh()} />

<style>
	.alert {
		margin: 0.75rem 1rem 0;
	}
	.none {
		margin: 1.25rem;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		font-size: 1.0625rem;
		font-variant-numeric: tabular-nums;
	}
	h2 {
		margin: 0;
		font-size: 1.1875rem;
		letter-spacing: -0.02em;
	}
	h2 a {
		/* A full target without extra room around the words. */
		display: inline-block;
		margin-block: -0.75rem;
		padding-block: 0.75rem;
		color: inherit;
		text-decoration: none;
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.act .go {
		flex: 1 1 auto;
	}
	.changed {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0;
	}
	.changed button {
		min-height: 44px;
		padding: 0 0.75rem;
		border: 0;
		background: none;
		color: inherit;
		font-weight: 700;
		text-decoration: underline;
		cursor: pointer;
	}
	.rows a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 60px;
		border-top: 1px solid var(--color-border);
		color: inherit;
		font-size: 1.0625rem;
		text-decoration: none;
	}
	.rows b {
		font-size: 1.1875rem;
		letter-spacing: -0.02em;
	}
	.rows span {
		color: var(--color-muted);
	}
	/* On a phone the last ride and the goal are in the picture and the week. */
	.rows.more {
		display: none;
	}
	.week-scroll {
		display: contents;
	}
	@container home (max-width: 43.24rem) {
		/* Only the week yields inside a constrained phone card; actions stay in normal flow. */
		.week-scroll {
			display: grid;
			flex: 1 1 auto;
			align-content: start;
			gap: inherit;
			min-height: 2lh;
			overflow-y: auto;
		}
		:global(.week-scroll[data-overflow='clip']) {
			overflow-y: clip;
		}
		.act,
		.changed,
		.rows {
			flex: none;
		}
	}
	@container home (max-height: 18rem) and (max-width: 43.24rem) {
		/* When text constrains the card, actions precede the week in the same normal flow. */
		.act,
		.changed {
			order: -1;
		}
	}
	@container home (min-width: 43.25rem) {
		.rows.more {
			display: block;
		}
	}
</style>
