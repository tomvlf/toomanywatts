<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { PlannedWorkout } from '../application/dto';

	/**
	 * One week's workouts from the athlete's Intervals.icu calendar, read-only. They sit
	 * beside the coach's plan and never change it; missing durations and loads show `--`.
	 */
	let { workouts }: { workouts: readonly PlannedWorkout[] } = $props();

	const dayLabel = (day: string) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
	const duration = (seconds: number | null) => {
		if (seconds === null) return '--';
		const minutes = Math.round(seconds / 60);
		return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
	};
</script>

{#if workouts.length}
	<section class="planned" aria-label="Planned in Intervals.icu">
		<h3>Planned in Intervals.icu <span class="note">(read-only)</span></h3>
		<ul>
			{#each workouts as workout (workout.id)}
				<li>
					<span class="day">{dayLabel(workout.day)}</span>
					<span class="name">{workout.name}</span>
					<span class="meta">
						{workout.type ?? '--'} · {duration(workout.movingSeconds)} h · load
						{workout.load === null ? '--' : Math.round(workout.load)}
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.planned {
		margin: 0.25rem 0 1.25rem;
		padding: 0.5rem 0.75rem;
		border-left: 3px solid var(--color-border);
	}
	h3 {
		font-size: 1rem;
		margin: 0 0 0.25rem;
	}
	.note,
	.meta {
		color: var(--color-muted);
		font-weight: normal;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.25rem;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.75rem;
	}
	.day {
		min-width: 9ch;
	}
	.name {
		font-weight: 600;
	}
</style>
