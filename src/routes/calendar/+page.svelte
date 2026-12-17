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
		PlanCalendarDto,
		PlanCalendarSession
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import PlanWeek from '$lib/contexts/coaching/ui/PlanWeek.svelte';
	import WorkoutTile from '$lib/contexts/workouts/ui/WorkoutTile.svelte';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';

	/**
	 * The plan's month: planned sessions with their status and workout, done activities and a
	 * planned-against-done summary per week, from the same read model as Coach and Home.
	 */
	const pad = (n: number) => String(n).padStart(2, '0');
	const thisMonth = () => {
		const now = new Date();
		return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}`;
	};
	const asked = page.url.searchParams.get('month') ?? '';
	let month = $state(/^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : thisMonth());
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
	const title = $derived(
		new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, {
			month: 'long',
			year: 'numeric',
			timeZone: 'UTC'
		})
	);
	const weekHeading = (start: string) =>
		`Week of ${new Date(`${start}T12:00:00Z`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'long',
			timeZone: 'UTC'
		})}`;

	async function load(value: string) {
		calendar = null;
		const [from, to] = bounds(value);
		try {
			const result = await (await application()).planCalendar(from, to);
			if (value === month) calendar = result;
		} catch (error) {
			if (value === month) calendar = { ok: false, error: String(error) };
		}
	}
	$effect(() => {
		void load(month);
	});

	/**
	 * Intervals.icu's planned workouts, read-only and only when this browser is connected.
	 * Opening the calendar reads the copy on this device; only the refresh button asks
	 * Intervals.icu. `connected` stays false (and the bar hidden) without a link.
	 */
	let connected = $state(false);
	let planned = $state<PlannedView | null>(null);
	let online = $state(globalThis.navigator?.onLine !== false);
	const plannedRange = (value: string) => {
		// A month's weeks can start up to six days before it and end six days after it.
		const [from, to] = bounds(value);
		const day = (date: string, by: number) =>
			new Date(Date.parse(`${date}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
		return [day(from, -6), day(to, 6)] as const;
	};
	async function loadPlanned(value: string) {
		try {
			const app = await integrations();
			const link = app.connection();
			const view = app.planned(...plannedRange(value));
			if (value !== month) return;
			connected = link.ok && link.value !== null;
			planned = view.ok ? view.value : null;
		} catch {
			connected = false;
		}
	}
	$effect(() => {
		void loadPlanned(month);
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
		if (result.ok) await loadPlanned(month);
		return result;
	}
	const weekEnd = (start: string) =>
		new Date(Date.parse(`${start}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
	const plannedIn = (start: string) => {
		const end = weekEnd(start);
		return (planned?.workouts ?? []).filter((row) => row.day >= start && row.day <= end);
	};

	function go(value: string) {
		month = value;
		void goto(resolve(`/calendar?month=${value}`), { replace: true, shallow: true });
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

<h1>Calendar</h1>
<nav class="months" aria-label="Month">
	<button type="button" onclick={() => go(shift(month, -1))}>Previous month</button>
	<h2 aria-live="polite">{title}</h2>
	<button type="button" onclick={() => go(shift(month, 1))}>Next month</button>
	<button type="button" onclick={() => go(thisMonth())}>Today</button>
</nav>
{#if launchError}<p role="alert">{launchError}</p>{/if}
{#if connected}
	<IntervalsCalendarBar view={planned} {online} refresh={refreshPlanned} />
{/if}

{#if calendar === null}
	<p role="status">Reading your plan and activities...</p>
{:else if !calendar.ok}
	<p role="alert">Couldn't read the calendar. {calendar.error}</p>
{:else}
	{@const plan = calendar.value}
	{#if plan.planId}
		{#if plan.goal}<p>Goal: {plan.goal.name}, {plan.goal.date}.</p>{/if}
	{:else}
		<p>
			No saved plan: the calendar shows your activities. <a href={resolve('/coach')}>
				Create a plan in Coach
			</a> to see planned sessions here.
		</p>
	{/if}
	{#each plan.weeks as week (week.start)}
		<PlanWeek {week} heading={weekHeading(week.start)}>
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
							width={160}
							height={32}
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

<style>
	.months {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		margin-bottom: 1rem;
	}
	.months h2 {
		margin: 0;
		min-width: 10ch;
		font-size: 1.3rem;
	}
	.months button {
		min-height: 44px;
	}
	.workout {
		margin: 0.2rem 0;
	}
</style>
