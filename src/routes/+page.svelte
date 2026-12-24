<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import HomeDashboard from '$lib/contexts/app-shell/ui/home/HomeDashboard.svelte';
	import { combinedSource } from '$lib/contexts/analysis/ui/form-gauges';
	import { getSport } from '$lib/shared-kernel/sports';
	import {
		localDay,
		weekStreak
	} from '$lib/contexts/analysis/application/queries/activity-calendar';
	import type { GoalEvent } from '$lib/contexts/coaching/application/dto';
	import type {
		PlanCalendarSession,
		PlanCalendarWeek
	} from '$lib/contexts/coaching/application/queries/plan-calendar';

	/**
	 * Home: one look at form, the next session, this week against the plan, the streak and
	 * the goal, from the same plan calendar as Coach and Calendar. Workouts live in Library.
	 */
	type Loaded = {
		/** Every sport's load added up: fatigue from a ride carries into the next run. */
		form: HomeForm | null;
		week: PlanCalendarWeek | null;
		next: (PlanCalendarSession & { date: string }) | null;
		nextTitle: string | null;
		goal: GoalEvent | null;
		today: string;
		streak: number | null;
		planId: string | null;
	};
	type HomeForm = { ctl: number | null; atl: number | null; tsb: number | null; source: string };
	const sportLabel = (id: string) => {
		const found = getSport(id);
		return found.ok ? found.value.label : id;
	};
	let data = $state<Loaded | null>(null);
	let error = $state('');
	let launchError = $state('');

	onMount(() => {
		let active = true;
		void (async () => {
			try {
				const app = await application();
				const now = Date.now();
				const today = new Date(now).toISOString().slice(0, 10);
				const until = new Date(now + 13 * 86_400_000).toISOString().slice(0, 10);
				const [calendar, activities] = await Promise.all([
					app.planCalendar(today, until),
					app.activities()
				]);
				if (!calendar.ok) throw Error(calendar.error);
				const plan = calendar.value;
				const next =
					plan.weeks
						.flatMap((week) =>
							week.days.flatMap((day) =>
								day.sessions.map((session) => ({ ...session, date: day.date }))
							)
						)
						.find((session) => session.date >= today && session.status === 'planned') ?? null;
				const [form, title] = await Promise.all([
					app.combinedForm(),
					next ? app.get(next.workoutId) : Promise.resolve(null)
				]);
				const counted = activities.ok
					? activities.value
							.filter((item) => !item.simulated && item.recordedAt != null)
							.map((item) => localDay(item.recordedAt!))
					: null;
				if (!active) return;
				data = {
					form:
						form.ok && form.value
							? {
									...form.value,
									source: combinedSource(form.value.sports, form.value.methods, sportLabel)
								}
							: null,
					week: plan.weeks[0] ?? null,
					next,
					nextTitle: title?.ok ? title.value.name : null,
					goal: plan.goal,
					today: plan.today,
					streak: counted ? weekStreak(counted, localDay(now)) : null,
					planId: plan.planId
				};
			} catch (cause) {
				if (active) error = cause instanceof Error ? cause.message : String(cause);
			}
		})();
		return () => {
			active = false;
		};
	});

	async function start(plannedSessionId: string) {
		if (!data?.planId) return;
		launchError = '';
		try {
			await goto(resolve('/player'), {
				state: { plannedSession: { planId: data.planId, plannedSessionId } }
			});
		} catch (cause) {
			launchError = `Couldn't open the recorder. Try again. ${String(cause)}`;
		}
	}
</script>

<section class="banner">
	<h1 class="visually-hidden">Today</h1>
	<p>Your form, your next session and your week, kept on this device.</p>
	<a href={resolve('/library')}>Browse workouts</a>
	<svg viewBox="0 0 440 200" aria-hidden="true">
		{#each Array(16) as _, i (i)}
			<path
				transform={`translate(${i * 2} ${i * 6})`}
				d="M-10 140 C40 140 55 60 110 74 S175 150 244 57 S330 88 450 -10"
				fill="none"
				class="wave"
				stroke-width="2"
			/>
		{/each}
	</svg>
</section>
{#if launchError}<p role="alert">{launchError}</p>{/if}
{#if error}
	<p role="alert">Couldn't read your plan and activities. {error}</p>
{:else if !data}
	<p role="status">Reading your plan and activities...</p>
{:else}
	<HomeDashboard {...data} hasPlan={data.planId !== null} {start} />
{/if}

<style>
	.banner {
		background: var(--color-brand-bg);
		color: var(--color-brand-text);
		padding: clamp(1.5rem, 4vw, 3rem);
		border-radius: 1.2rem;
		position: relative;
		overflow: hidden;
		margin-bottom: 1.5rem;
	}
	.banner a {
		background: var(--color-brand-accent);
		color: var(--color-brand-on-accent);
		padding: 0 1rem;
		border-radius: 0.45rem;
		text-decoration: none;
	}
	.wave {
		stroke: var(--color-brand-accent);
	}
	svg {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 43%;
		pointer-events: none;
	}
	@media (max-width: 800px) {
		svg {
			position: relative;
			width: 100%;
			height: 75px;
			margin-bottom: -1.6rem;
			display: block;
		}
	}
</style>
