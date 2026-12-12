<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { GeneratePlanInput } from '../application/dto';
	import { EstimateCapacity } from '../application/use-cases/EstimateCapacity';

	let { create }: { create: (input: GeneratePlanInput) => Promise<Result<void>> } = $props();

	// Sunday is index zero in the planner's UTC calendar, even when displayed last.
	const days = [
		{ label: 'Monday', weekday: 1 },
		{ label: 'Tuesday', weekday: 2 },
		{ label: 'Wednesday', weekday: 3 },
		{ label: 'Thursday', weekday: 4 },
		{ label: 'Friday', weekday: 5 },
		{ label: 'Saturday', weekday: 6 },
		{ label: 'Sunday', weekday: 0 }
	];
	let saving = $state(false);
	let error = $state('');
	let weeklyMinutes = $state<number | null | undefined>(90);
	let dailyMinutes = $state<Partial<Record<number, number | null>>>({});
	const availability = $derived(
		days.flatMap(({ weekday }) => {
			const minutes = dailyMinutes[weekday];
			return typeof minutes === 'number' ? [{ weekday, minutes, sport: 'ride' }] : [];
		})
	);
	const availableMinutes = $derived(availability.reduce((total, day) => total + day.minutes, 0));
	const capacity = $derived(
		typeof weeklyMinutes === 'number' &&
			Number.isInteger(weeklyMinutes) &&
			weeklyMinutes >= 1 &&
			weeklyMinutes <= 360 &&
			availability.every(
				({ minutes }) => Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440
			)
			? EstimateCapacity({
					effort: null,
					ramp: null,
					volume: { requestedMinutes: weeklyMinutes, availableMinutes, recentWeeklyMinutes: null }
				})
			: null
	);

	/**
	 * Translate the rider's dates and minute ceilings into the first-release cycling
	 * request. Blank days are unavailable, while missing training history stays
	 * null. The goal and dates identify the plan without randomness.
	 */
	async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }): Promise<void> {
		event.preventDefault();
		if (saving) return;
		const data = new FormData(event.currentTarget);
		const goalName = String(data.get('goalName')).trim();
		if (!goalName || !availability.length) {
			error = 'Enter a goal name and available minutes for at least one day.';
			return;
		}

		saving = true;
		error = '';
		try {
			const startDate = String(data.get('startDate'));
			const goalDate = String(data.get('goalDate'));
			const id = `cycling:${startDate}:${goalDate}:${encodeURIComponent(goalName)}`;
			const result = await create({
				id,
				goal: { id: `${id}-goal`, name: goalName, date: goalDate, priority: 'B' },
				startDate,
				availability,
				weeklyMinutes: Number(data.get('weeklyMinutes')),
				volumeTier: 'low',
				periodization: 'linear',
				evidence: {
					asOf: null,
					sufficiency: 'missing',
					ftpWatts: null,
					recentWeeklyMinutes: null,
					recentWeeklyTss: null,
					longestSessionMinutes: null
				}
			});
			if (!result.ok) error = result.error;
		} catch (cause) {
			error = `Couldn't finish creating the plan. Refresh the page before trying again. ${String(cause)}`;
		} finally {
			saving = false;
		}
	}
</script>

<form onsubmit={submit}>
	<p>
		Without verified training history, the coach schedules only easy rides and leaves days empty
		when no whole workout fits. Allow at least 60 minutes on a day to fit the built-in endurance
		ride.
	</p>
	<fieldset disabled={saving}>
		<legend>Goal and schedule</legend>
		<label>Goal name <input name="goalName" required maxlength="100" /></label>
		<label>Start date (UTC) <input name="startDate" type="date" required /></label>
		<label>Goal date (UTC) <input name="goalDate" type="date" required /></label>
		<label>
			Weekly riding limit (minutes)
			<input
				name="weeklyMinutes"
				type="number"
				min="1"
				max="360"
				bind:value={weeklyMinutes}
				required
			/>
		</label>
	</fieldset>
	<fieldset disabled={saving} aria-describedby="available-hint">
		<legend>Available minutes by day</legend>
		<p id="available-hint">Leave unavailable days blank.</p>
		{#each days as day (day.weekday)}
			<label>
				{day.label}
				<input
					name={`day-${day.weekday}`}
					type="number"
					min="1"
					max="1440"
					bind:value={dailyMinutes[day.weekday]}
				/>
			</label>
		{/each}
	</fieldset>
	<div aria-live="polite">
		{#if capacity?.ok}
			<p>
				{availableMinutes} minutes available per week.
				{#if capacity.value.volume.calendarGapMinutes > 0}
					Your riding limit is {capacity.value.volume.calendarGapMinutes} minutes higher.
				{:else}
					Your riding limit fits the time you entered.
				{/if}
			</p>
			<p>Recent training volume is unknown. Calendar fit does not show what you can sustain.</p>
		{:else if capacity}
			<p role="alert">Couldn't compare weekly time. {capacity.error}</p>
		{:else}
			<p>Enter valid minutes to compare your weekly limit with your available time.</p>
		{/if}
	</div>
	<button type="submit" disabled={saving}>
		{saving ? 'Creating plan...' : 'Create cycling plan'}
	</button>
	{#if error}<p role="alert">{error}</p>{/if}
</form>

<style>
	form {
		max-width: 36rem;
	}
	fieldset {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
		margin: 1rem 0;
		border: 1px solid #b7c8dc;
	}
	fieldset p {
		grid-column: 1 / -1;
		margin: 0;
	}
	label {
		display: grid;
		gap: 0.25rem;
	}
	input {
		min-width: 0;
		min-height: 2rem;
		font: inherit;
	}
	button {
		min-height: 3rem;
	}
	[role='alert'] {
		overflow-wrap: anywhere;
	}
	@media (max-width: 420px) {
		fieldset {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
