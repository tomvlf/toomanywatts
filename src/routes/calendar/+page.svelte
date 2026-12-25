<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { application, bus, integrations } from '$lib/composition';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import {
		calendarMonth,
		type CalendarWeekView,
		type ElsewhereItem
	} from '$lib/contexts/coaching/application/queries/calendar-month';
	import {
		mondayOf,
		shiftDay,
		type PlanCalendarDto
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import CalendarPage from '$lib/contexts/coaching/ui/calendar/CalendarPage.svelte';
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
	let elsewhere = $state<readonly ElsewhereItem[]>([]);
	/** Whether nothing was ever recorded; read only when the shown month is empty and planless. */
	let activitiesEmpty = $state<boolean | null>(null);
	let launchError = $state('');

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
		} catch {
			if (!mine()) return;
			connected = false;
			elsewhere = [];
		}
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
		const changed = () => {
			activitiesEmpty = null;
			void load();
			void readToday();
		};
		const stops = [
			bus.on('SessionSaved', changed),
			bus.on('SessionReviewed', changed),
			bus.on('AnalysisQueueDrained', changed),
			bus.on('PlanAdapted', changed),
			bus.on('PlanEvidenceRefreshed', changed),
			bus.on('PlanReplanned', changed),
			bus.on('PlanRevised', changed)
		];
		return () => {
			setBleed(false);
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
</script>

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
	{workout}
	{onpick}
	{onmonth}
	{ontoday}
	{ongoal}
	onretry={() => void load()}
	{onstart}
/>
