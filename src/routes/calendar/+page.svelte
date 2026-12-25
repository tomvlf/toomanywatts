<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import { application, bus, integrations } from '$lib/composition';
	import IntervalsCalendarBar from '$lib/contexts/integrations/ui/IntervalsCalendarBar.svelte';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import {
		calendarMonth,
		type CalendarItem,
		type CalendarWeekView,
		type ElsewhereItem
	} from '$lib/contexts/coaching/application/queries/calendar-month';
	import { kindLabel } from '$lib/contexts/coaching/application/queries/coach-road';
	import {
		mondayOf,
		shiftDay,
		type PlanCalendarDto
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import { ruleWords, type MoveDayView } from '$lib/contexts/coaching/application/queries/move-days';
	import type { QuickWorkout } from '$lib/contexts/coaching/application/queries/quick-workouts';
	import { sportLabel } from '$lib/contexts/coaching/application/dto';
	import type {
		AthleteChange,
		ChangePlanByHandResult,
		HandChange
	} from '$lib/contexts/coaching/application/use-cases/ChangePlanByHand';
	import CalendarPage from '$lib/contexts/coaching/ui/calendar/CalendarPage.svelte';
	import type { DragHandlers } from '$lib/contexts/coaching/ui/calendar/drag.svelte';
	import { weekdayLong } from '$lib/contexts/coaching/ui/calendar/format';
	import { monthOf } from '$lib/contexts/coaching/ui/month-grid';
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { Result } from '$lib/shared-kernel/types';
	import { readPlan, type TodayPlan } from '../today';

	/**
	 * The calendar page. /calendar opens this month with today chosen, ?day= that day and its
	 * month, ?month= that month with today still chosen, ?week= (old links) that Monday.
	 * Anything invalid opens as without it. The address follows with replace and shallow.
	 * "Today" is always the read model's own day, never the browser's date.
	 */

	// The address, read once: a shallow replace must not reopen the page.
	const params = page.url.searchParams;
	const isDay = (value: string | null): value is string =>
		value != null &&
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		!Number.isNaN(Date.parse(`${value}T00:00:00Z`));
	const isMonth = (value: string | null): value is string =>
		value != null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
	const askedDay = params.get('day');
	const askedWeek = params.get('week');
	const initialDay = isDay(askedDay) ? askedDay : isDay(askedWeek) ? askedWeek : null;
	const askedMonth = params.get('month');
	const initialMonth = isMonth(askedMonth)
		? askedMonth
		: initialDay != null
			? monthOf(initialDay)
			: null;

	/** The shown month; null until the first read says what today is. */
	let month = $state<string | null>(initialMonth);
	/** The month the newest load is for; the old month stays on screen until it arrives. */
	let requested = $state<string | null>(initialMonth);
	let chosen = $state<string | null>(initialDay);
	let calendar = $state<PlanCalendarDto | null>(null);
	let loadError = $state<string | null>(null);
	let todayRead = $state<Result<TodayPlan> | null>(null);
	let connected = $state(false);
	let online = $state(globalThis.navigator?.onLine !== false);
	/** When the Intervals.icu copy on this device was fetched; null when there is none. */
	let intervalsFetchedAt = $state<number | null>(null);
	let elsewhere = $state<readonly ElsewhereItem[]>([]);
	/** Whether nothing was ever recorded; read only when the shown month is empty and planless. */
	let activitiesEmpty = $state<boolean | null>(null);
	let launchError = $state('');
	// Changing the plan: one save at a time, its message, and the sheets that ask for it.
	let saving = $state(false);
	let message = $state<{ text: string; undo: AthleteChange | null } | null>(null);
	let changeError = $state<string | null>(null);
	let moveOpen = $state(false);
	let moveTitle = $state('');
	let moveDaysView = $state<readonly MoveDayView[] | null>(null);
	let moveSessionId = $state<string | null>(null);
	let addOpen = $state(false);
	let addDay = $state('');
	let addRows = $state<readonly QuickWorkout[] | null>(null);
	/** The bars that changed, named for one view transition only. */
	let glide = $state<readonly string[]>([]);
	let focusRequest = $state<{ day: string; n: number } | null>(null);
	let focusSeq = 0;
	/** A drag or our own save defers the bus's redraws; they read again when it ends. */
	let dragging = $state(false);
	let applying = $state(false);
	let pendingReload = $state(false);

	/** The shown month's grid: the Monday of its first day to the Sunday after its last. */
	const range = (value: string) => {
		const [year, number] = value.split('-').map(Number);
		const last = `${value}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, '0')}`;
		const from = mondayOf(`${value}-01`);
		let start = from;
		while (shiftDay(start, 7) <= last) start = shiftDay(start, 7);
		return [from, shiftDay(start, 6)] as const;
	};

	const weeks = $derived<readonly CalendarWeekView[]>(
		calendar && month ? calendarMonth({ calendar, month, elsewhere }) : []
	);
	const today = $derived(calendar?.today ?? null);
	const goal = $derived(
		calendar?.goal ? { name: calendar.goal.name, date: calendar.goal.date } : null
	);
	const planId = $derived(calendar?.planId ?? null);
	/** Today is past the goal day: the page behaves as without a plan, bars kept. */
	const planOver = $derived(goal != null && today != null && today > goal.date);
	/** The chosen day falls inside the plan's own first and last day. */
	const insidePlan = $derived(
		chosen != null &&
			calendar?.firstDay != null &&
			calendar?.lastDay != null &&
			chosen >= calendar.firstDay &&
			chosen <= calendar.lastDay
	);
	const chosenDay = $derived(
		weeks.flatMap((week) => week.days).find((day) => day.date === chosen) ?? null
	);
	const monthEmpty = $derived(
		weeks.length > 0 &&
			weeks
				.flatMap((week) => week.days)
				.filter((day) => day.inMonth)
				.every((day) => day.items.length === 0)
	);
	/** No plan and nothing recorded at all: the empty state replaces the page. */
	const empty = $derived(
		calendar != null && planId == null && monthEmpty && activitiesEmpty === true
	);

	// The coach's offer for today: Start, the note, or the error that hides Start.
	const coachDay = $derived(todayRead?.ok === true ? todayRead.value.day : null);
	const decision = $derived(coachDay?.overview.decision ?? null);
	const note = $derived(todayRead?.ok === true ? todayRead.value.note : null);
	const coachOffers = $derived(decision?.session != null);
	const decisionError = $derived(
		todayRead != null && !todayRead.ok
			? `Couldn't read the coach's offer for today. ${todayRead.error}`
			: null
	);
	/** Start only when the offered session is on today's card. */
	const start = $derived.by(() => {
		const offered = decision;
		if (!offered?.session || chosen !== today || !chosenDay) return null;
		if (!chosenDay.items.some((item) => item.session?.id === offered.session?.id)) return null;
		return { planId: offered.planId, sessionId: offered.session.id };
	});
	const notice = $derived([decisionError, launchError].filter(Boolean).join(' ') || null);

	/** Title and blocks of a planned workout, read once per workout by stable ID. */
	const workouts: Record<
		string,
		Promise<{ title: string | null; profile: WorkoutProfileDto | null }>
	> = {};
	function workout(id: string) {
		const cached = workouts[id];
		if (cached) return cached;
		const read = (async () => {
			const [app, profile] = await Promise.all([application(), workoutProfile(id)]);
			const found = await app.get(id);
			return {
				title: found.ok ? found.value.name : null,
				profile: profile.ok ? profile.value : null
			};
		})().catch(() => ({ title: null, profile: null }));
		workouts[id] = read;
		return read;
	}

	function writeAddress() {
		if (month == null) return;
		const query =
			chosen != null && monthOf(chosen) === month ? `day=${chosen}` : `month=${month}`;
		void goto(resolve(`/calendar?${query}`), { replace: true, shallow: true });
	}

	/** Intervals.icu's planned workouts, read-only from the copy on this device. */
	async function loadElsewhere(from: string, to: string, mine: () => boolean) {
		try {
			const app = await integrations();
			const link = app.connection();
			const read = app.planned(from, to);
			if (!mine()) return;
			connected = link.ok && link.value !== null;
			elsewhere =
				read.ok && read.value
					? read.value.workouts.map((row) => ({
							id: row.id,
							day: row.day,
							name: row.name,
							type: row.type,
							minutes: row.movingSeconds == null ? null : Math.round(row.movingSeconds / 60),
							load: row.load
						}))
					: [];
			intervalsFetchedAt = read.ok && read.value ? read.value.fetchedAt : null;
		} catch {
			if (!mine()) return;
			connected = false;
			elsewhere = [];
			intervalsFetchedAt = null;
		}
	}

	/** Fetch the Intervals.icu copy again, only when the athlete presses Refresh. */
	async function refreshPlanned() {
		return (await integrations()).refreshPlanned();
	}

	async function load() {
		let target = requested;
		const mine = () => target === requested;
		try {
			const app = await application();
			if (target == null) {
				// No address month yet: a one-week probe learns the plan's own today.
				const probe = await app.planCalendar('2000-01-03', '2000-01-09');
				if (!mine()) return;
				if (!probe.ok) {
					loadError = `Couldn't read your calendar. ${probe.error}`;
					return;
				}
				target = monthOf(probe.value.today);
				requested = target;
				if (chosen == null) chosen = probe.value.today;
			}
			const [from, to] = range(target);
			const result = await app.planCalendar(from, to);
			if (!mine()) return;
			if (!result.ok) {
				// The last good month stays on screen.
				loadError = `Couldn't read your calendar. ${result.error}`;
				return;
			}
			loadError = null;
			calendar = result.value;
			month = target;
			if (chosen == null) chosen = result.value.today;
			await loadElsewhere(from, to, mine);
			if (!mine()) return;
			writeAddress();
		} catch (cause) {
			if (!mine()) return;
			loadError = `Couldn't read your calendar. ${String(cause)}`;
		}
	}

	async function readToday() {
		try {
			todayRead = await readPlan(await application());
		} catch (cause) {
			todayRead = { ok: false, error: String(cause) };
		}
	}

	onMount(() => {
		setBleed(true);
		void load();
		void readToday();
		const update = () => (online = navigator.onLine);
		window.addEventListener('online', update);
		window.addEventListener('offline', update);
		const changed = () => {
			// No redraw during a drag or our own save; read again when it ends.
			if (dragging || applying) {
				pendingReload = true;
				return;
			}
			activitiesEmpty = null;
			void load();
			void readToday();
		};
		// A recalculation may arrive while a sheet is open: the sheet's days are stale.
		const revised = () => {
			moveOpen = false;
			addOpen = false;
			changed();
		};
		const stops = [
			bus.on('SessionSaved', changed),
			bus.on('SessionReviewed', changed),
			bus.on('AnalysisQueueDrained', changed),
			bus.on('PlanAdapted', changed),
			bus.on('PlanEvidenceRefreshed', changed),
			bus.on('PlanReplanned', revised),
			bus.on('PlanRevised', revised),
			// A refreshed Intervals.icu copy, by the button here or by a background sync.
			bus.on('IntervalsPlannedRefreshed', changed)
		];
		return () => {
			setBleed(false);
			window.removeEventListener('online', update);
			window.removeEventListener('offline', update);
			for (const stop of stops) stop();
		};
	});

	// Whether nothing was ever recorded: read only when the shown month is empty and planless.
	$effect(() => {
		if (calendar == null || planId != null || !monthEmpty || activitiesEmpty != null) return;
		void (async () => {
			try {
				const list = await (await application()).activities();
				activitiesEmpty = list.ok ? list.value.length === 0 : null;
			} catch {
				activitiesEmpty = null;
			}
		})();
	});

	function onpick(day: string) {
		chosen = day;
		focusRequest = null;
		if (monthOf(day) !== month) {
			requested = monthOf(day);
			void load();
		} else writeAddress();
	}
	function onmonth(target: string) {
		if (target === month) return;
		requested = target;
		void load();
	}
	function ontoday() {
		if (today == null) return;
		onpick(today);
	}
	function ongoal() {
		if (goal != null) onpick(goal.date);
	}
	async function onstart() {
		const current = start;
		if (!current) return;
		launchError = '';
		try {
			await goto(resolve('/player'), {
				state: {
					plannedSession: { planId: current.planId, plannedSessionId: current.sessionId }
				}
			});
		} catch (cause) {
			launchError = `Couldn't open the recorder. Try again. ${String(cause)}`;
		}
	}

	/* ---------- Changing the plan ---------- */

	const lowerFirst = (words: string) => words.charAt(0).toLowerCase() + words.slice(1);
	/** A session's name as the card showed it, read before the change redraws. */
	const itemName = (sessionId: string): string =>
		weeks
			.flatMap((week) => week.days)
			.flatMap((day) => day.items)
			.find((item) => item.session?.id === sessionId)?.name ?? 'Workout';

	/** The message of a move: the swap, or the new day with the rule it goes past. */
	const moveWords =
		(day: string) =>
		(result: ChangePlanByHandResult): { text: string; undo: boolean } => {
			const swapped = result.swappedWith ? itemName(result.swappedWith.id) : null;
			if (swapped) return { text: `Swapped with ${lowerFirst(swapped)}`, undo: true };
			const warning = result.overridden[0] ? ruleWords(result.overridden[0].id) : null;
			return {
				text: `Moved to ${weekdayLong(day)}${warning ? `. ${warning}` : ''}`,
				undo: true
			};
		};

	/**
	 * Save one change and only then draw it: the pressed button stays disabled while the
	 * save runs, a failure shows as an alert that stays, and the bars that changed glide
	 * to their new day in one view transition. The chosen day follows a moved workout.
	 */
	async function apply(
		change: HandChange,
		describe: (result: ChangePlanByHandResult) => { text: string; undo: boolean },
		follow?: string
	) {
		if (saving || planId == null) return;
		saving = true;
		changeError = null;
		message = null;
		applying = true;
		try {
			const app = await application();
			const result = await app.changePlanByHand(planId, change);
			if (!result.ok) {
				changeError = result.error;
				return;
			}
			const words = describe(result.value);
			message = { text: words.text, undo: words.undo ? result.value.undo : null };
			if (follow) {
				chosen = follow;
				focusRequest = { day: follow, n: ++focusSeq };
				if (monthOf(follow) !== month) requested = monthOf(follow);
			}
			glide =
				change.kind === 'add'
					? []
					: [change.sessionId, result.value.swappedWith?.id ?? ''].filter(Boolean);
			await tick();
			await reloadSmooth();
		} catch (cause) {
			changeError = `Couldn't save the change. ${String(cause)}`;
		} finally {
			saving = false;
			applying = false;
			glide = [];
			if (pendingReload) {
				pendingReload = false;
				activitiesEmpty = null;
				void load();
				void readToday();
			}
		}
	}

	/** Reload inside one view transition when bars glide; with reduced motion, just draw. */
	async function reloadSmooth() {
		const reduced =
			globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
		if (glide.length === 0 || reduced || !document.startViewTransition) {
			await load();
			await readToday();
			return;
		}
		document.documentElement.classList.add('cal-glide');
		const transition = document.startViewTransition(async () => {
			await load();
			await readToday();
			await tick();
		});
		transition.ready.catch(() => {});
		try {
			await transition.finished;
		} catch {
			// A skipped transition still made the change; only its animation is missing.
		} finally {
			document.documentElement.classList.remove('cal-glide');
		}
	}

	async function onmove(item: CalendarItem) {
		if (!item.session || planId == null || saving) return;
		moveSessionId = item.session.id;
		moveTitle = `Move ${item.name.toLowerCase()}`;
		moveDaysView = null;
		moveOpen = true;
		try {
			const app = await application();
			const days = await app.moveDays(planId, item.session.id, elsewhere);
			if (!moveOpen || moveSessionId !== item.session.id) return;
			if (!days.ok) {
				changeError = days.error;
				moveOpen = false;
				return;
			}
			moveDaysView = days.value;
		} catch (cause) {
			changeError = `Couldn't read the days. ${String(cause)}`;
			moveOpen = false;
		}
	}

	async function onmoveto(day: string) {
		const sessionId = moveSessionId;
		moveOpen = false;
		if (!sessionId) return;
		await apply({ kind: 'move', sessionId, to: day }, moveWords(day), day);
	}

	async function onskip(item: CalendarItem) {
		if (!item.session) return;
		const name = item.name;
		await apply({ kind: 'skip', sessionId: item.session.id }, () => ({
			text: `${name} skipped`,
			undo: true
		}));
	}

	async function onrestore(item: CalendarItem) {
		if (!item.session) return;
		const name = item.name;
		await apply({ kind: 'restore', sessionId: item.session.id }, () => ({
			text: `${name} is back`,
			undo: true
		}));
	}

	async function onremove(item: CalendarItem) {
		if (!item.session) return;
		const name = item.name;
		await apply({ kind: 'remove', sessionId: item.session.id }, () => ({
			text: `${name} removed`,
			undo: true
		}));
	}

	async function onadd() {
		if (chosen == null || planId == null || saving) return;
		addDay = chosen;
		addRows = null;
		addOpen = true;
		try {
			const app = await application();
			const rows = await app.quickWorkouts();
			if (!addOpen) return;
			if (!rows.ok) {
				changeError = rows.error;
				addOpen = false;
				return;
			}
			addRows = rows.value;
		} catch (cause) {
			changeError = `Couldn't read the workouts. ${String(cause)}`;
			addOpen = false;
		}
	}

	async function onaddpick(row: QuickWorkout) {
		const day = addDay;
		addOpen = false;
		const name = kindLabel(row.intensity, row.sport, sportLabel);
		await apply(
			{ kind: 'add', workoutId: row.workout.id, date: day },
			() => ({ text: `${name} added`, undo: true }),
			day
		);
	}

	/** Reopen a session the coach paired by day; the pair is never made again. */
	async function onunlink(item: CalendarItem) {
		if (!item.session || planId == null || saving) return;
		saving = true;
		changeError = null;
		message = null;
		applying = true;
		try {
			const app = await application();
			const result = await app.unlinkSessionMatch(planId, item.session.id);
			if (!result.ok) {
				changeError = result.error;
				return;
			}
			await load();
			await readToday();
		} catch (cause) {
			changeError = `Couldn't unlink the session. ${String(cause)}`;
		} finally {
			saving = false;
			applying = false;
			if (pendingReload) {
				pendingReload = false;
				activitiesEmpty = null;
				void load();
				void readToday();
			}
		}
	}

	async function onundo() {
		const undo = message?.undo;
		if (!undo) return;
		await apply(undo, () => ({ text: 'Undone', undo: false }), undo.kind === 'move' ? undo.to : undefined);
	}

	/** Dragging planned bars: targets are days from today on, inside the plan, not the goal day. */
	const dragHandlers: DragHandlers = {
		canDrop: (day, sessionId) => {
			if (today == null || planId == null || planOver) return false;
			if (day < today) return false;
			if (goal != null && day === goal.date) return false;
			const first = calendar?.firstDay;
			const last = calendar?.lastDay;
			if (first == null || last == null || day < first || day > last) return false;
			// Not the day it already stands on: that move would change nothing.
			const current = weeks
				.flatMap((week) => week.days)
				.find((view) => view.items.some((item) => item.session?.id === sessionId));
			return current == null || current.date !== day;
		},
		onDrop: (sessionId, day) => {
			void apply({ kind: 'move', sessionId, to: day }, moveWords(day), day);
		},
		onLive: (live) => {
			dragging = live;
			if (!live && pendingReload) {
				pendingReload = false;
				activitiesEmpty = null;
				void load();
				void readToday();
			}
		},
		// A glide transition owns the input while it runs; a drag started now would
		// measure a page that is still moving.
		canStart: () => !document.documentElement.classList.contains('cal-glide')
	};
	const drag = $derived(planId != null && !planOver && today != null ? dragHandlers : null);
</script>

{#snippet intervalsLine()}
	<IntervalsCalendarBar fetchedAt={intervalsFetchedAt} {online} refresh={refreshPlanned} />
{/snippet}

<CalendarPage
	{month}
	{today}
	{weeks}
	{chosen}
	{goal}
	{planId}
	{planOver}
	{start}
	{coachOffers}
	{note}
	{notice}
	loadError={loadError}
	{empty}
	{connected}
	{intervalsLine}
	{workout}
	{saving}
	{insidePlan}
	message={message ? { text: message.text, undo: message.undo != null } : null}
	{changeError}
	{focusRequest}
	{glide}
	{drag}
	bind:moveOpen
	moveTitle={moveTitle}
	moveDays={moveDaysView}
	bind:addOpen
	{addDay}
	addRows={addRows}
	{onpick}
	{onmonth}
	{ontoday}
	{ongoal}
	onretry={() => void load()}
	{onstart}
	{onmove}
	{onskip}
	{onrestore}
	{onremove}
	{onunlink}
	{onadd}
	onmoveto={(day) => void onmoveto(day)}
	onaddpick={(row) => void onaddpick(row)}
	onundo={() => void onundo()}
	onexpire={() => (message = null)}
/>
