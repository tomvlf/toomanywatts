<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { plannedWorkoutReader } from '$lib/planned-workout';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import { application, bus, integrations, showUsedSports, shownSports } from '$lib/composition';
	import IntervalsCalendarBar from '$lib/contexts/integrations/ui/IntervalsCalendarBar.svelte';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import {
		calendarMonth,
		type CalendarItem,
		type CalendarWeekView,
		type ElsewhereItem
	} from '$lib/contexts/coaching/application/queries/calendar-month';
	import {
		mondayOf,
		shiftDay,
		type PlanCalendarDto
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import type { MoveDayView } from '$lib/contexts/coaching/application/queries/move-days';
	import type { QuickWorkout } from '$lib/contexts/coaching/application/queries/quick-workouts';
	import type {
		AthleteChange,
		ChangePlanByHandResult,
		HandChange
	} from '$lib/contexts/coaching/application/use-cases/ChangePlanByHand';
	import CalendarPage from '$lib/contexts/coaching/ui/calendar/CalendarPage.svelte';
	import type { DragHandlers } from '$lib/contexts/coaching/ui/calendar/drag.svelte';
	import { weekdayLong } from '$lib/contexts/coaching/ui/calendar/format';
	import { monthOf } from '$lib/contexts/coaching/ui/month-grid';
	import { messages } from '$lib/contexts/coaching/ui/messages';
	import type { Result } from '$lib/shared-kernel/types';
	import { readPlan, type TodayPlan } from '../today';
	import { onNewDay } from '../new-day';
	import { plannedSessionDestination } from '../pool/navigation';

	/** The active locale's words; the layout re-mounts this page on a language switch. */
	const m = messages();

	/**
	 * The calendar page. /calendar opens this month with today chosen, ?day= that day and its
	 * month, ?month= that month with today still chosen, ?week= (old links) that Monday.
	 * Anything invalid opens as without it. The address follows with replace and shallow.
	 * "Today" is always the read model's own day, never the browser's date.
	 */

	// The address, read once: a shallow replace must not reopen the page.
	const params = page.url.searchParams;
	/** Whether a text is a real date. */
	const isDay = (value: string | null): value is string =>
		value != null &&
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		!Number.isNaN(Date.parse(`${value}T00:00:00Z`));
	/** Whether a text is a real month. */
	const isMonth = (value: string | null): value is string =>
		value != null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
	/** The day in the address. */
	const askedDay = params.get('day');
	/** The week in the address, from old links. */
	const askedWeek = params.get('week');
	/** The day the page opens with; null when none was asked for. */
	const initialDay = isDay(askedDay) ? askedDay : isDay(askedWeek) ? askedWeek : null;
	/** The month in the address. */
	const askedMonth = params.get('month');
	/** The month the page opens with; null when none was asked for. */
	const initialMonth = isMonth(askedMonth)
		? askedMonth
		: initialDay != null
			? monthOf(initialDay)
			: null;

	/** The shown month; null until the first read says what today is. */
	let month = $state<string | null>(initialMonth);
	/** The month the newest load is for; the old month stays on screen until it arrives. */
	let requested = $state<string | null>(initialMonth);
	/** The chosen day. */
	let chosen = $state<string | null>(initialDay);
	/** The plan and the activities of the shown weeks. */
	let calendar = $state<PlanCalendarDto | null>(null);
	/** Why the calendar could not be read, in words. */
	let loadError = $state<string | null>(null);
	/** The coach's advice for today. */
	let todayRead = $state<Result<TodayPlan> | null>(null);
	/** Whether an Intervals.icu account is connected. */
	let connected = $state(false);
	/** Whether there is a connection to the internet. */
	let online = $state(globalThis.navigator?.onLine !== false);
	/** When the Intervals.icu copy on this device was fetched; null when there is none. */
	let intervalsFetchedAt = $state<number | null>(null);
	/** The workouts that were planned in Intervals.icu. */
	let elsewhere = $state<readonly ElsewhereItem[]>([]);
	/** Whether nothing was ever recorded; read only when the shown month is empty and planless. */
	let activitiesEmpty = $state<boolean | null>(null);
	/** Why the recorder could not be opened, in words. */
	let launchError = $state('');
	// Changing the plan: one save at a time, its message, and the sheets that ask for it.
	let saving = $state(false);
	/** What was changed, with a way to undo it. */
	let message = $state<{ text: string; undo: AthleteChange | null } | null>(null);
	/** Why a change could not be saved, in words. */
	let changeError = $state<string | null>(null);
	/** Whether the choice of another day is open. */
	let moveOpen = $state(false);
	/** The title above that choice. */
	let moveTitle = $state('');
	/** The days to choose from. */
	let moveDaysView = $state<readonly MoveDayView[] | null>(null);
	/** The workout that is being moved. */
	let moveSessionId = $state<string | null>(null);
	/** Whether the list of workouts to add is open. */
	let addOpen = $state(false);
	/** The day to add a workout to. */
	let addDay = $state('');
	/** The workouts to choose from. */
	let addRows = $state<readonly QuickWorkout[] | null>(null);
	/** The bars that changed, named for one view transition only. */
	let glide = $state<readonly string[]>([]);
	/** The day that must get the keyboard, for example after a move. */
	let focusRequest = $state<{ day: string; n: number } | null>(null);
	/** Counts those requests, so the same day can be asked for twice. */
	let focusSeq = 0;
	/** A drag or our own save defers the bus's redraws; they read again when it ends. */
	let dragging = $state(false);
	/** True while a change is being saved. */
	let applying = $state(false);
	/** Whether to read again when the drag or the save ends. */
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

	/** The weeks of the month. */
	const weeks = $derived<readonly CalendarWeekView[]>(
		calendar && month ? calendarMonth({ calendar, month, elsewhere }) : []
	);
	/** Today, as the plan counts it. */
	const today = $derived(calendar?.today ?? null);
	/** The goal and its day; null without one. */
	const goal = $derived(
		calendar?.goal ? { name: calendar.goal.name, date: calendar.goal.date } : null
	);
	/** The unique name of the plan; null without a plan. */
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
	/** Everything on the chosen day. */
	const chosenDay = $derived(
		weeks.flatMap((week) => week.days).find((day) => day.date === chosen) ?? null
	);
	/** Whether the month holds nothing. */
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
	/** What the coach advises for today. */
	const decision = $derived(coachDay?.overview.decision ?? null);
	/** The coach's words for today. */
	const note = $derived(todayRead?.ok === true ? todayRead.value.note : null);
	/** Whether the coach offers a workout today. */
	const coachOffers = $derived(decision?.session != null);
	/** Why the coach's offer could not be read, in words. */
	const decisionError = $derived(
		todayRead != null && !todayRead.ok ? m.error_coach_offer(todayRead.error) : null
	);
	/** Start only when the offered session is on today's card. */
	const start = $derived.by(() => {
		const offered = decision;
		if (!offered?.session || chosen !== today || !chosenDay) return null;
		if (!chosenDay.items.some((item) => item.session?.id === offered.session?.id)) return null;
		return { planId: offered.planId, sessionId: offered.session.id };
	});
	/** The messages above the calendar. */
	const notice = $derived([decisionError, launchError].filter(Boolean).join(' ') || null);

	/** Reads a planned workout. */
	const workout = plannedWorkoutReader();

	/** Whether another page was chosen. */
	let leaving = false;
	beforeNavigate(({ to }) => (leaving = to?.route.id !== '/calendar'));
	/** Puts the shown month or day in the address. */
	function writeAddress() {
		// A late answer must not pull back an athlete who already chose another page.
		if (month == null || leaving) return;
		const query = chosen != null && monthOf(chosen) === month ? `day=${chosen}` : `month=${month}`;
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
		return (await integrations()).refreshPlanned({ force: true });
	}

	/** Reads the calendar. */
	async function load() {
		let target = requested;
		/** Whether this is still the newest question. */
		const mine = () => target === requested;
		try {
			const app = await application();
			if (target == null) {
				// No address month yet: a one-week probe learns the plan's own today.
				const probe = await app.planCalendar('2000-01-03', '2000-01-09');
				if (!mine()) return;
				if (!probe.ok) {
					loadError = m.error_calendar(probe.error);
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
				loadError = m.error_calendar(result.error);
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
			loadError = m.error_calendar(String(cause));
		}
	}

	/** Reads the coach's advice for today. */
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
		/** Notes whether there is an internet connection. */
		const update = () => (online = navigator.onLine);
		window.addEventListener('online', update);
		window.addEventListener('offline', update);
		/** Reads again after something changed. */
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
			onNewDay(() => {
				// The chosen day follows only when it was today.
				if (chosen === today) chosen = null;
				changed();
			}),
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

	/** Chooses a day. */
	function onpick(day: string) {
		chosen = day;
		focusRequest = null;
		if (monthOf(day) !== month) {
			requested = monthOf(day);
			void load();
		} else writeAddress();
	}
	/** Shows another month. */
	function onmonth(target: string) {
		if (target === month) return;
		requested = target;
		void load();
	}
	/** Goes to today. */
	function ontoday() {
		if (today == null) return;
		onpick(today);
	}
	/** Goes to the day of the goal. */
	function ongoal() {
		if (goal != null) onpick(goal.date);
	}
	/** Opens the recorder with today's workout. */
	async function onstart() {
		const current = start;
		if (!current) return;
		launchError = '';
		try {
			const destination = plannedSessionDestination(
				coachDay?.overview.plan,
				current.planId,
				current.sessionId
			);
			const state = {
				plannedSession: { planId: current.planId, plannedSessionId: current.sessionId }
			};
			await (destination.kind === 'pool'
				? goto(resolve('/pool/[id]', { id: destination.workoutId }), { state })
				: goto(resolve('/player'), { state }));
		} catch (cause) {
			launchError = m.error_recorder(String(cause));
		}
	}

	/* ---------- Changing the plan ---------- */

	/** A session's name as the card showed it, in the active locale. */
	const nameOf = (item: CalendarItem): string =>
		item.session ? m.kind_sport(item.session.kind, item.session.sport) : item.name;
	/** A session's name as the card showed it, read before the change redraws, in lower case. */
	const itemName = (sessionId: string): string => {
		const item = weeks
			.flatMap((week) => week.days)
			.flatMap((day) => day.items)
			.find((item) => item.session?.id === sessionId);
		if (!item) return m.workout;
		return item.session ? m.kind_sport_low(item.session.kind, item.session.sport) : item.name;
	};

	/** The message of a move: the swap, or the new day with the rule it goes past. */
	const moveWords =
		(day: string) =>
		(result: ChangePlanByHandResult): { text: string; undo: boolean } => {
			const swapped = result.swappedWith ? itemName(result.swappedWith.id) : null;
			if (swapped) return { text: m.swapped_with(swapped), undo: true };
			const warning = result.overridden[0] ? m.rule_words(result.overridden[0].id) : null;
			return {
				text: m.moved_to(weekdayLong(day), warning),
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
			changeError = m.error_save_change(String(cause));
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
		const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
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

	/** Opens the choice of another day for a workout. */
	async function onmove(item: CalendarItem) {
		if (!item.session || planId == null || saving) return;
		moveSessionId = item.session.id;
		moveTitle = m.move_title(m.kind_sport_low(item.session.kind, item.session.sport));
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
			changeError = m.error_read_days(String(cause));
			moveOpen = false;
		}
	}

	/** Moves the workout to the chosen day. */
	async function onmoveto(day: string) {
		const sessionId = moveSessionId;
		moveOpen = false;
		if (!sessionId) return;
		await apply({ kind: 'move', sessionId, to: day }, moveWords(day), day);
	}

	/** Skips a workout. */
	async function onskip(item: CalendarItem) {
		if (!item.session) return;
		const name = nameOf(item);
		await apply({ kind: 'skip', sessionId: item.session.id }, () => ({
			text: m.name_skipped(name),
			undo: true
		}));
	}

	/** Brings a skipped workout back. */
	async function onrestore(item: CalendarItem) {
		if (!item.session) return;
		const name = nameOf(item);
		await apply({ kind: 'restore', sessionId: item.session.id }, () => ({
			text: m.name_back(name),
			undo: true
		}));
	}

	/** Takes a workout out of the plan. */
	async function onremove(item: CalendarItem) {
		if (!item.session) return;
		const name = nameOf(item);
		await apply({ kind: 'remove', sessionId: item.session.id }, () => ({
			text: m.name_removed(name),
			undo: true
		}));
	}

	/** Opens the list of workouts to add. */
	async function onadd() {
		if (chosen == null || planId == null || saving) return;
		addDay = chosen;
		addRows = null;
		addOpen = true;
		try {
			const app = await application();
			const [rows] = await Promise.all([app.quickWorkouts(), showUsedSports()]);
			if (!addOpen) return;
			if (!rows.ok) {
				changeError = rows.error;
				addOpen = false;
				return;
			}
			addRows = rows.value.filter((row) => shownSports.list.some(({ id }) => id === row.sport));
		} catch (cause) {
			changeError = m.error_read_workouts(String(cause));
			addOpen = false;
		}
	}

	/** Adds the chosen workout. */
	async function onaddpick(row: QuickWorkout) {
		const day = addDay;
		addOpen = false;
		const name = m.kind_sport(row.intensity, row.sport);
		await apply(
			{ kind: 'add', workoutId: row.workout.id, date: day },
			() => ({ text: m.name_added(name), undo: true }),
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
			changeError = m.error_unlink(String(cause));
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

	/** Undoes the last change. */
	async function onundo() {
		const undo = message?.undo;
		if (!undo) return;
		await apply(
			undo,
			() => ({ text: m.undone, undo: false }),
			undo.kind === 'move' ? undo.to : undefined
		);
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
	/** The rules for dragging; null when there is nothing to drag. */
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
	{loadError}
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
	{moveTitle}
	moveDays={moveDaysView}
	bind:addOpen
	{addDay}
	{addRows}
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
