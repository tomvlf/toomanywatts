<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application, integrations } from '$lib/composition';
	import IntervalsCalendarBar from '$lib/contexts/integrations/ui/IntervalsCalendarBar.svelte';
	import IntervalsPlannedWeek from '$lib/contexts/integrations/ui/IntervalsPlannedWeek.svelte';
	import type { PlannedView } from '$lib/contexts/integrations/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import type {
		PlanCalendarDay,
		PlanCalendarDto,
		PlanCalendarSession
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import PlanWeek from '$lib/contexts/coaching/ui/PlanWeek.svelte';
	import PlanMonth from '$lib/contexts/coaching/ui/PlanMonth.svelte';
	import WorkoutTile from '$lib/contexts/workouts/ui/WorkoutTile.svelte';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';
	import {
		isoWeek,
		mondayOf,
		shiftDay
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import {
		formWord,
		goalCountdown
	} from '$lib/contexts/coaching/application/queries/coach-summary';
	import FormTiles from '$lib/contexts/analysis/ui/FormTiles.svelte';
	import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
	import { combinedSource } from '$lib/contexts/analysis/ui/form-gauges';
	import { getSport } from '$lib/shared-kernel/sports';

	/**
	 * The plan's week or month: planned sessions with their status and workout, done activities
	 * and a planned-against-done week column, from the same read model as Coach and Home.
	 * The week view is the default; `?month=YYYY-MM` opens a month, `?week=YYYY-MM-DD` a week.
	 */
	const pad = (n: number) => String(n).padStart(2, '0');
	const thisMonth = () => {
		const now = new Date(Date.now());
		return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}`;
	};
	const thisWeek = () => mondayOf(new Date(Date.now()).toISOString().slice(0, 10));
	const askedMonth = page.url.searchParams.get('month') ?? '';
	const askedWeek = page.url.searchParams.get('week') ?? '';
	const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(askedMonth);
	const validWeek =
		/^\d{4}-\d{2}-\d{2}$/.test(askedWeek) && !Number.isNaN(Date.parse(`${askedWeek}T00:00:00Z`));
	let view = $state<'week' | 'month'>(validMonth && !validWeek ? 'month' : 'week');
	let month = $state(validMonth ? askedMonth : thisMonth());
	let weekStart = $state(validWeek ? mondayOf(askedWeek) : thisWeek());
	/** The shown period as one key, so a late read for another period is dropped. */
	const period = $derived(view === 'week' ? `week:${weekStart}` : `month:${month}`);
	let form = $state<CombinedFormDto | null>(null);
	let formLoading = $state(true);
	let formError = $state('');
	let calendar = $state<Result<PlanCalendarDto> | null>(null);
	let launchError = $state('');
	// A plain cache, not state: it is filled while the weeks render, and its promises are
	// awaited in the markup, so writing it must not count as a state change during render.
	const workouts: Record<
		string,
		Promise<{ title: string | null; profile: WorkoutProfileDto | null }>
	> = {};

	const bounds = (value: string) => {
		const [year, number] = value.split('-').map(Number);
		const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
		return [`${value}-01`, `${value}-${pad(last)}`] as const;
	};
	const shift = (value: string, by: number) => {
		const [year, number] = value.split('-').map(Number);
		const date = new Date(Date.UTC(year, number - 1 + by, 1));
		return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
	};
	const longDay = (day: string, year = false) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			...(year ? { year: 'numeric' } : {}),
			timeZone: 'UTC'
		});
	const title = $derived(
		view === 'week'
			? `Week ${isoWeek(weekStart)}`
			: new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, {
					month: 'long',
					year: 'numeric',
					timeZone: 'UTC'
				})
	);
	const subtitle = $derived(
		view === 'week' ? `${longDay(weekStart)} – ${longDay(shiftDay(weekStart, 6), true)}` : ''
	);
	const weekHeading = (start: string) =>
		`Week ${isoWeek(start)}: ${longDay(start)} – ${longDay(shiftDay(start, 6))}`;
	/** The shown days, inclusive. */
	const range = (key: string) => {
		const [kind, value] = key.split(':') as ['week' | 'month', string];
		return kind === 'week' ? ([value, shiftDay(value, 6)] as const) : bounds(value);
	};

	async function load(key: string) {
		calendar = null;
		form = null;
		formError = '';
		formLoading = true;
		const [from, to] = range(key);
		try {
			const app = await application();
			const result = await app.planCalendar(from, to);
			if (key !== period) return;
			calendar = result;
			const read = await app.combinedForm();
			if (key !== period) return;
			if (read.ok) form = read.value;
			else formError = read.error;
		} catch (error) {
			if (key === period) {
				if (calendar === null) calendar = { ok: false, error: String(error) };
				else formError = String(error);
			}
		} finally {
			if (key === period) formLoading = false;
		}
	}
	const getSportLabel = (id: string) => {
		const sport = getSport(id);
		return sport.ok ? sport.value.label : id;
	};
	$effect(() => {
		void load(period);
	});

	/**
	 * Intervals.icu's planned workouts, read-only and only when this browser is connected.
	 * Opening the calendar reads the copy on this device; only the refresh button asks
	 * Intervals.icu. `connected` stays false (and the bar hidden) without a link.
	 */
	let connected = $state(false);
	let planned = $state<PlannedView | null>(null);
	let online = $state(globalThis.navigator?.onLine !== false);
	const plannedRange = (key: string) => {
		// A month's weeks can start up to six days before it and end six days after it.
		const [from, to] = range(key);
		return [shiftDay(from, -6), shiftDay(to, 6)] as const;
	};
	async function loadPlanned(key: string) {
		try {
			const app = await integrations();
			const link = app.connection();
			const read = app.planned(...plannedRange(key));
			if (key !== period) return;
			connected = link.ok && link.value !== null;
			planned = read.ok ? read.value : null;
		} catch {
			connected = false;
		}
	}
	$effect(() => {
		void loadPlanned(period);
	});
	$effect(() => {
		const update = () => (online = navigator.onLine);
		addEventListener('online', update);
		addEventListener('offline', update);
		return () => {
			removeEventListener('online', update);
			removeEventListener('offline', update);
		};
	});
	async function refreshPlanned() {
		const result = await (await integrations()).refreshPlanned();
		if (result.ok) await loadPlanned(period);
		return result;
	}
	const weekEnd = (start: string) =>
		new Date(Date.parse(`${start}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
	const plannedIn = (start: string) => {
		const end = weekEnd(start);
		return (planned?.workouts ?? []).filter((row) => row.day >= start && row.day <= end);
	};
	const plannedOn = (day: string) => (planned?.workouts ?? []).filter((row) => row.day === day);
	const hours = (seconds: number | null) => {
		if (seconds === null) return '--';
		const total = Math.round(seconds / 60);
		return `${Math.floor(total / 60)}:${pad(total % 60)} h`;
	};

	function show(next: 'week' | 'month', value: string) {
		view = next;
		if (next === 'week') weekStart = value;
		else month = value;
		const query = next === 'week' ? `week=${value}` : `month=${value}`;
		void goto(resolve(`/calendar?${query}`), { replace: true, shallow: true });
	}
	const step = (by: number) =>
		view === 'week' ? show('week', shiftDay(weekStart, by * 7)) : show('month', shift(month, by));
	const showCurrent = () =>
		view === 'week' ? show('week', thisWeek()) : show('month', thisMonth());
	/** Switching views keeps the shown period: a week opens its month, a month its first week. */
	function switchTo(next: 'week' | 'month') {
		if (next === view) return;
		if (next === 'month') show('month', weekStart.slice(0, 7));
		else {
			const current = thisWeek();
			show('week', current.slice(0, 7) === month ? current : mondayOf(`${month}-01`));
		}
	}

	/** Title and blocks of a planned workout, read once per workout by stable ID. */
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

	async function ride(planId: string, plannedSessionId: string) {
		launchError = '';
		try {
			await goto(resolve('/player'), { state: { plannedSession: { planId, plannedSessionId } } });
		} catch (error) {
			launchError = `Couldn't open the recorder. Try again. ${String(error)}`;
		}
	}
</script>

<svelte:head>
	<title>Calendar | Too Many Watts</title>
</svelte:head>

<h1 class="visually-hidden">Calendar</h1>
{#if calendar?.ok}
	{@const plan = calendar.value}
	<section class="banner" aria-label="Where you stand">
		<p class="sentence">
			{#if formLoading}
				…
			{:else if formError}
				Form --
			{:else if form?.tsb != null}
				Form {Math.round(form.tsb)} · {formWord(form.tsb)}
			{:else}
				Form --
			{/if}
			{#if plan.goal}
				· {goalCountdown(plan.goal, plan.today)}
			{/if}
		</p>
		{#if formError}
			<p role="status">{formError}</p>
		{:else if !formLoading}
			<FormTiles
				{form}
				source={form ? combinedSource(form.sports, form.methods, getSportLabel) : undefined}
			/>
		{/if}
	</section>
{/if}

<header class="head">
	<div class="title">
		<h2 aria-live="polite">{title}</h2>
		{#if subtitle}<p class="subtitle">{subtitle}</p>{/if}
	</div>
	<nav class="steps" aria-label={view === 'week' ? 'Week' : 'Month'}>
		<button type="button" onclick={() => step(-1)}>
			<span aria-hidden="true">‹</span>
			<span class="visually-hidden">Previous {view}</span>
		</button>
		<button type="button" onclick={showCurrent}>This {view}</button>
		<button type="button" onclick={() => step(1)}>
			<span aria-hidden="true">›</span>
			<span class="visually-hidden">Next {view}</span>
		</button>
	</nav>
</header>
<div class="tools">
	<div class="views" role="group" aria-label="View">
		<button type="button" aria-pressed={view === 'month'} onclick={() => switchTo('month')}>
			Month
		</button>
		<button type="button" aria-pressed={view === 'week'} onclick={() => switchTo('week')}>
			Week
		</button>
	</div>
	<ul class="legend" aria-label="Session status">
		<li data-status="completed"><span aria-hidden="true"></span>Done</li>
		<li data-status="planned"><span aria-hidden="true"></span>Planned</li>
		<li data-status="withheld"><span aria-hidden="true"></span>Held back</li>
		<li data-status="missed"><span aria-hidden="true"></span>Missed</li>
	</ul>
</div>
{#if launchError}<p role="alert">{launchError}</p>{/if}
{#if connected}
	<IntervalsCalendarBar view={planned} {online} refresh={refreshPlanned} />
{/if}

{#if calendar === null}
	<p role="status">Loading…</p>
{:else if !calendar.ok}
	<p role="alert">{calendar.error}</p>
{:else}
	{@const plan = calendar.value}
	{#if !plan.planId}
		<p>
			No plan · <a href={resolve('/coach')}>Create one</a>
		</p>
	{/if}
	{#if view === 'month'}
		<PlanMonth weeks={plan.weeks} {month} caption={title} onweek={(start) => show('week', start)}>
			{#snippet label(planned: PlanCalendarSession)}
				{#await workout(planned.workoutId)}
					{getSportLabel(planned.sport)}
				{:then found}
					<a href={resolve('/workout/[id]', { id: planned.workoutId })}>
						{found.title ?? getSportLabel(planned.sport)}
					</a>
				{/await}
			{/snippet}
			{#snippet extra(day: PlanCalendarDay)}
				{#if connected}
					{#each plannedOn(day.date) as row (row.id)}
						<li class="chip intervals">
							<span class="visually-hidden">Planned in Intervals.icu:</span>
							<span class="intervals-name">{row.name}</span>
							<span class="intervals-meta">
								{hours(row.movingSeconds)} · <span class="visually-hidden">load</span>
								{row.load === null ? '--' : Math.round(row.load)}
							</span>
						</li>
					{/each}
				{/if}
			{/snippet}
		</PlanMonth>
	{:else}
		{#each plan.weeks as week (week.start)}
			<PlanWeek {week} heading={weekHeading(week.start)} hideHeading>
				{#snippet session(planned: PlanCalendarSession, day)}
					{#await workout(planned.workoutId) then found}
						<p class="workout">
							<a href={resolve('/workout/[id]', { id: planned.workoutId })}>
								{found.title ?? 'Open the workout'}
							</a>
						</p>
						{#if found.profile}
							<WorkoutTile
								profile={found.profile}
								label="{found.title ?? 'Workout'} blocks"
								width={140}
								height={28}
							/>
						{/if}
					{/await}
					{#if day.today && planned.status === 'planned' && plan.planId}
						<button type="button" onclick={() => ride(plan.planId!, planned.id)}>Ride this</button>
					{/if}
				{/snippet}
			</PlanWeek>
			{#if connected}<IntervalsPlannedWeek workouts={plannedIn(week.start)} />{/if}
		{/each}
	{/if}
{/if}

<style>
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.5rem;
		padding: 0.6rem 0.9rem;
		margin-bottom: 1.25rem;
		border: 1px solid var(--color-border-soft);
		border-radius: 0.5rem;
		background: var(--color-surface-raised);
	}
	.banner :global(.as-of) {
		flex-basis: 100%;
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	.sentence {
		margin: 0;
		flex: 1 1 18rem;
		font-weight: 600;
		color: var(--color-text-strong);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: 0.5rem 1rem;
	}
	.title h2 {
		margin: 0;
		font-size: 1.5rem;
	}
	.subtitle {
		margin: 0.15rem 0 0;
		color: var(--color-muted);
	}
	.steps {
		display: flex;
		gap: 0.25rem;
	}
	.steps button,
	.views button {
		min-height: 44px;
		min-width: 44px;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		margin: 0.75rem 0 0.25rem;
	}
	.views {
		display: inline-flex;
		padding: 0.15rem;
		gap: 0.15rem;
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		background: var(--color-surface-sunken);
	}
	.views button {
		border: 1px solid transparent;
		background: transparent;
		color: var(--color-text);
	}
	.views button[aria-pressed='true'] {
		border-color: var(--color-border-strong);
		background: var(--color-surface-raised);
		color: var(--color-text-strong);
		font-weight: 600;
	}
	.legend {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		font-size: 0.9rem;
		color: var(--color-muted);
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.legend span {
		width: 0.3rem;
		height: 1rem;
		border-radius: 0.15rem;
		background: var(--action);
	}
	.legend [data-status='completed'] span {
		background: var(--color-ok);
	}
	.legend [data-status='withheld'] span {
		background: var(--color-warn);
	}
	.legend [data-status='missed'] span {
		background: var(--color-danger);
	}
	.workout {
		margin: 0.2rem 0;
	}
	.chip.intervals {
		border-left-style: dashed;
		border-left-color: var(--color-border-strong);
	}
	.intervals-name {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
	}
	.intervals-meta {
		display: block;
		color: var(--color-muted);
	}
</style>
