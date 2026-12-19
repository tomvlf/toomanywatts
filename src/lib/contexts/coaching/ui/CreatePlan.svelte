<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { planSportOptions } from './plan-sports';
	import {
		VOLUME_TIERS,
		type GeneratePlanInput,
		type PlanningEvidence,
		type PlanPreviewDto
	} from '../application/dto';
	import { planningEvidenceFor } from '../application/queries/planning-history';
	import { EstimateCapacity } from '../application/use-cases/EstimateCapacity';
	import SeasonPreview from './SeasonPreview.svelte';
	import { PHASES } from './season-chart';
	import { seasonShapes } from '../application/queries/season-shapes';

	let {
		create,
		preview = null,
		history = null
	}: {
		create: (input: GeneratePlanInput) => Promise<Result<void>>;
		/** The season these options would generate, from the same planner; nothing is saved. */
		preview?: ((input: GeneratePlanInput) => Promise<Result<PlanPreviewDto>>) | null;
		/** Every sport's saved history for this page; composition re-reads it when generating. */
		history: readonly PlanningEvidence[] | null;
	} = $props();

	// Offered from the sport registry: a sport added later appears with no change here.
	const sportOptions = planSportOptions();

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
	const tierOptions = [
		{ value: 'low', short: 'Low' },
		{ value: 'medium', short: 'Medium' },
		{ value: 'high', short: 'High' }
	] as const satisfies readonly { value: GeneratePlanInput['volumeTier']; short: string }[];
	const periodizationOptions = [
		{ value: 'linear', label: 'Linear' },
		{ value: 'block', label: 'Block' },
		{ value: 'reverse-linear', label: 'Reverse-linear' },
		{ value: 'polarized', label: 'Polarized' },
		{ value: 'pyramidal', label: 'Pyramidal' }
	] as const satisfies readonly {
		value: GeneratePlanInput['periodization'];
		label: string;
	}[];
	const priorityOptions = [
		{ value: 'A', short: 'Biggest goal' },
		{ value: 'B', short: 'Important goal' },
		{ value: 'C', short: 'Training ride' }
	] as const satisfies readonly {
		value: GeneratePlanInput['goal']['priority'];
		short: string;
	}[];
	// The planner's taper by priority, capped at a quarter of a short season.
	const TAPER = { A: 14, B: 7, C: 3 } as const;
	// How each periodization splits the weeks before the taper, from the planner's templates.
	const SHAPES = Object.fromEntries(seasonShapes().map((shape) => [shape.id, shape]));
	const FOCUS = {
		base: 'base',
		aerobic: 'aerobic',
		threshold: 'threshold',
		vo2max: 'VO2max',
		race: 'race-specific'
	} as const;
	let saving = $state(false);
	let error = $state('');
	let goalName = $state('');
	let startDate = $state('');
	let goalDate = $state('');
	let weeklyMinutes = $state<number | null | undefined>(90);
	let volumeTier = $state<GeneratePlanInput['volumeTier']>('low');
	let periodization = $state<GeneratePlanInput['periodization']>('linear');
	// Until the athlete picks one, run-only plans default to pyramidal: mostly easy running
	// with a moderate share of threshold work, the most common distribution in distance runners.
	let periodizationChosen = $state(false);
	let priority = $state<GeneratePlanInput['goal']['priority']>('B');
	let dailyMinutes = $state<Partial<Record<number, number | null>>>({});
	let dailySport = $state<Record<number, SportId>>(
		Object.fromEntries(days.map(({ weekday }) => [weekday, sportOptions[0]?.value ?? 'ride']))
	);
	// The requested weekly limit never exceeds the selected tier's ceiling.
	const weeklyCeiling = $derived(VOLUME_TIERS[volumeTier][1]);
	const tierFloor = $derived(VOLUME_TIERS[volumeTier][0]);
	const availability = $derived(
		days.flatMap(({ weekday }) => {
			const minutes = dailyMinutes[weekday];
			return typeof minutes === 'number' ? [{ weekday, minutes, sport: dailySport[weekday] }] : [];
		})
	);
	// Each chosen sport is planned from its own history, never another sport's.
	const chosenSports = $derived(
		sportOptions.filter((option) => availability.some((day) => day.sport === option.value))
	);
	const runOnly = $derived(
		chosenSports.length > 0 && chosenSports.every((option) => option.value === 'run')
	);
	$effect(() => {
		if (!periodizationChosen) periodization = runOnly ? 'pyramidal' : 'linear';
	});
	const sportHistory = $derived(
		chosenSports.map((option) => ({
			...option,
			evidence: history ? planningEvidenceFor(history, option.value, option.method) : null
		}))
	);
	const availableMinutes = $derived(availability.reduce((total, day) => total + day.minutes, 0));
	// Missing history stays null so the preview states what is unknown instead of guessing:
	// one unknown sport makes the combined average unknown rather than understated.
	const recentMinutes = $derived(
		sportHistory.length && sportHistory.every((item) => item.evidence?.recentWeeklyMinutes != null)
			? sportHistory.reduce((sum, item) => sum + item.evidence!.recentWeeklyMinutes!, 0)
			: null
	);
	const capacity = $derived(
		typeof weeklyMinutes === 'number' &&
			Number.isInteger(weeklyMinutes) &&
			weeklyMinutes >= 1 &&
			weeklyMinutes <= weeklyCeiling &&
			availability.every(
				({ minutes }) => Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440
			)
			? EstimateCapacity({
					effort: null,
					ramp: null,
					volume: {
						requestedMinutes: weeklyMinutes,
						availableMinutes,
						recentWeeklyMinutes: recentMinutes
					}
				})
			: null
	);
	const recentGap = $derived(capacity?.ok ? capacity.value.volume.recentVolumeGapMinutes : null);

	/**
	 * The plan request for these options. The evidence is the no-history placeholder for the
	 * first chosen sport: composition replaces it with saved history, one entry per sport.
	 * The goal and dates identify the plan without randomness.
	 */
	function request(name: string, start: string, goal: string, minutes: number): GeneratePlanInput {
		const id = `${chosenSports.map((item) => item.value).join('+')}:${start}:${goal}:${encodeURIComponent(name)}`;
		const primary = chosenSports[0]!;
		return {
			id,
			goal: { id: `${id}-goal`, name, date: goal, priority },
			startDate: start,
			availability,
			weeklyMinutes: minutes,
			volumeTier,
			periodization,
			evidence: {
				sport: primary.value,
				loadMethod: primary.method,
				asOf: null,
				sufficiency: 'missing',
				ftpWatts: null,
				recentWeeklyMinutes: null,
				recentWeeklyTss: null,
				longestSessionMinutes: null
			}
		};
	}

	// The preview needs dates, a day and a valid weekly limit; the goal name is optional there.
	const previewRequest = $derived(
		capacity?.ok && startDate && goalDate && chosenSports.length
			? request(goalName.trim() || 'Goal', startDate, goalDate, weeklyMinutes as number)
			: null
	);
	let season = $state<PlanPreviewDto | null>(null);
	let seasonError = $state('');
	let seasonUpdating = $state(false);
	let previews = 0;
	// Recompute shortly after the options settle; an older, slower answer never wins.
	$effect(() => {
		const input = previewRequest;
		const run = preview;
		const ticket = ++previews;
		if (!input || !run) {
			season = null;
			seasonError = '';
			seasonUpdating = false;
			return;
		}
		seasonUpdating = true;
		const timer = setTimeout(async () => {
			try {
				const result = await run(input);
				if (ticket !== previews) return;
				if (result.ok) {
					season = result.value;
					seasonError = '';
				} else seasonError = result.error;
			} catch (cause) {
				if (ticket === previews) seasonError = String(cause);
			} finally {
				if (ticket === previews) seasonUpdating = false;
			}
		}, 300);
		return () => clearTimeout(timer);
	});

	/** Three short steps instead of one long form; a step must be valid before the next. */
	const STEPS = ['Goal', 'Days you can train', 'Season shape'] as const;
	let step = $state(1);
	let form: HTMLFormElement | undefined = $state();
	function next() {
		const fieldset = form?.querySelectorAll('fieldset')[step - 1];
		for (const element of fieldset?.elements ?? []) {
			const field = element as HTMLInputElement;
			if (field.checkValidity && !field.checkValidity()) {
				field.reportValidity();
				return;
			}
		}
		if (step === 2 && !availability.length) {
			error = 'Enter available minutes for at least one day.';
			return;
		}
		error = '';
		step += 1;
	}

	async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }): Promise<void> {
		event.preventDefault();
		if (saving) return;
		const data = new FormData(event.currentTarget);
		if (!goalName.trim() || !availability.length) {
			error = 'Enter a goal name and available minutes for at least one day.';
			return;
		}

		saving = true;
		error = '';
		try {
			const result = await create(
				request(
					goalName.trim(),
					String(data.get('startDate')),
					String(data.get('goalDate')),
					Number(data.get('weeklyMinutes'))
				)
			);
			if (!result.ok) error = result.error;
		} catch (cause) {
			error = `Couldn't finish creating the plan. Refresh the page before trying again. ${String(cause)}`;
		} finally {
			saving = false;
		}
	}
</script>

<form onsubmit={submit} bind:this={form}>
	<p class="progress" aria-live="polite">Step {step} of 3: {STEPS[step - 1]}</p>
	<fieldset disabled={saving} hidden={step !== 1}>
		<legend>Goal</legend>
		<label>
			Goal name <input name="goalName" required maxlength="100" bind:value={goalName} />
		</label>
		<label>
			Start date (UTC) <input name="startDate" type="date" required bind:value={startDate} />
		</label>
		<label>
			Goal date (UTC) <input name="goalDate" type="date" required bind:value={goalDate} />
		</label>
	</fieldset>
	<fieldset disabled={saving} hidden={step !== 2} aria-describedby="available-hint">
		<legend>Available minutes by day</legend>
		<p id="available-hint">Leave unavailable days blank.</p>
		<p>
			Choose a ride or a run for each available day. Without verified training history in a sport,
			the coach schedules only easy sessions in it and leaves days empty when no whole workout fits.
			No session is planned more than 10% longer than your longest one in that sport over the last
			30 days.
		</p>
		{#each days as day (day.weekday)}
			<div class="day">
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
				<select
					name={`sport-${day.weekday}`}
					aria-label={`${day.label} sport`}
					bind:value={dailySport[day.weekday]}
				>
					{#each sportOptions as option (option.value)}
						<option value={option.value}>{option.label}</option>
					{/each}
				</select>
			</div>
		{/each}
	</fieldset>
	<fieldset disabled={saving} hidden={step !== 3}>
		<legend>Season shape</legend>
		<fieldset class="cards priority">
			<legend>Goal priority</legend>
			{#each priorityOptions as option (option.value)}
				<label class="card">
					<input type="radio" name="goalPriority" value={option.value} bind:group={priority} />
					<span class="title">{option.value} · {TAPER[option.value]}-day taper</span>
					<span class="sub">{option.short}</span>
				</label>
			{/each}
		</fieldset>
		<fieldset class="cards tier">
			<legend>Volume tier</legend>
			{#each tierOptions as option (option.value)}
				<label class="card">
					<input type="radio" name="volumeTier" value={option.value} bind:group={volumeTier} />
					<span class="title">{option.short}</span>
					<span class="sub">up to {VOLUME_TIERS[option.value][1]} min a week</span>
				</label>
			{/each}
		</fieldset>
		<fieldset class="cards shapes">
			<legend>Periodization</legend>
			<p class="hint">
				How the weeks before the taper are split. Volume follows the same ramp and limits for every
				shape.
			</p>
			{#each periodizationOptions as option (option.value)}
				{@const shape = SHAPES[option.value]}
				<label class="card">
					<input
						type="radio"
						name="periodization"
						value={option.value}
						bind:group={periodization}
						onchange={() => (periodizationChosen = true)}
					/>
					<span class="title">{option.label}</span>
					<span class="strip" aria-hidden="true">
						{#each shape.stages as stage, index (index)}
							<span style:flex={stage.share} style:--phase={PHASES[stage.phase].color}></span>
						{/each}
					</span>
					<span class="sub">
						{shape.stages
							.map((stage) => `${Math.round(stage.share * 100)}% ${FOCUS[stage.focus]}`)
							.join(', ')}
					</span>
				</label>
			{/each}
		</fieldset>
		<label>
			Weekly training limit (minutes)
			<input
				name="weeklyMinutes"
				type="number"
				min="1"
				max={weeklyCeiling}
				bind:value={weeklyMinutes}
				required
			/>
		</label>
		<p>
			The tier and your weekly limit are ceilings, not quotas; days without a fitting whole workout
			stay empty.
		</p>
	</fieldset>
	{#if preview && step > 1}
		<SeasonPreview preview={season} updating={seasonUpdating} error={seasonError} {goalName} />
	{/if}
	<div aria-live="polite" hidden={step !== 3}>
		{#if runOnly && !periodizationChosen}
			<p>
				Periodization is set to pyramidal for running: mostly easy runs with some threshold work.
				Choose another to change it.
			</p>
		{/if}
		{#if capacity?.ok}
			<p>
				{availableMinutes} minutes available per week.
				{#if capacity.value.volume.calendarGapMinutes > 0}
					Your training limit is {capacity.value.volume.calendarGapMinutes} minutes higher.
				{:else}
					Your training limit fits the time you entered.
				{/if}
			</p>
			{#each sportHistory as item (item.value)}
				{#if item.evidence?.recentWeeklyMinutes == null}
					<p>Recent {item.noun} are unknown, so the coach plans them conservatively.</p>
				{:else}
					<p>
						Your saved {item.noun} average {item.evidence.recentWeeklyMinutes} minutes per week over the
						last four weeks; longest in 30 days: {item.evidence.longestSessionMinutes ?? '--'} minutes.
					</p>
				{/if}
			{/each}
			{#if recentMinutes === null}
				<p>Recent training volume is unknown. Calendar fit does not show what you can sustain.</p>
			{:else if recentGap !== null && recentGap > 0}
				<p>
					Your training limit is {recentGap} minutes above your recent weekly average; calendar fit does
					not show what you can sustain.
				</p>
			{:else}
				<p>
					Your recent weekly average is at or above your training limit. This does not establish
					readiness or goal feasibility.
				</p>
			{/if}
			{#if typeof weeklyMinutes === 'number' && weeklyMinutes < tierFloor}
				<p>
					Your weekly limit is below the {volumeTier} tier's {tierFloor}-minute minimum; the plan
					will not promise the goal is achievable.
				</p>
			{/if}
		{:else if capacity}
			<p role="alert">Couldn't compare weekly time. {capacity.error}</p>
		{:else}
			<p>Enter valid minutes to compare your weekly limit with your available time.</p>
		{/if}
	</div>
	<div class="actions">
		{#if step > 1}<button type="button" onclick={() => (step -= 1)} disabled={saving}>
				Back
			</button>{/if}
		{#if step < 3}
			<button type="button" onclick={next}>Next</button>
		{:else}
			<button type="submit" disabled={saving}>
				{saving ? 'Creating plan...' : 'Create plan'}
			</button>
		{/if}
	</div>
	{#if error}<p role="alert">{error}</p>{/if}
</form>

<style>
	form {
		max-width: 48rem;
	}
	fieldset,
	.actions,
	div[aria-live] {
		max-width: 36rem;
	}
	fieldset {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
		margin: 1rem 0;
		border: 1px solid var(--color-rule);
	}
	fieldset p {
		grid-column: 1 / -1;
		margin: 0;
	}
	label {
		display: grid;
		gap: 0.25rem;
	}
	input,
	select {
		min-width: 0;
		min-height: 2rem;
		font: inherit;
	}
	.day {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: 0.5rem;
	}
	button {
		min-height: 3rem;
	}
	fieldset[hidden],
	div[hidden] {
		display: none;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
	}
	.progress {
		font-weight: 600;
	}
	[role='alert'] {
		overflow-wrap: anywhere;
	}
	/* Choices as cards: the whole card is the radio's label, checked and focus shown on it. */
	fieldset.cards {
		grid-column: 1 / -1;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		border: 0;
	}
	fieldset.cards legend {
		font-weight: 650;
		margin-bottom: 0.35rem;
		padding: 0;
	}
	fieldset.shapes {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
	}
	.hint {
		color: var(--color-muted);
		font-size: 0.9rem;
	}
	.card {
		position: relative;
		align-content: start;
		gap: 0.3rem;
		min-height: 3rem;
		padding: 0.6rem 0.75rem;
		border: 1.5px solid var(--color-control-border);
		border-radius: 10px;
		background: var(--color-surface);
		cursor: pointer;
	}
	.card input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.card:has(input:checked) {
		border-color: var(--action);
		box-shadow: inset 0 0 0 2px var(--action);
		background: var(--color-action-soft);
	}
	.card:has(input:checked) .title,
	.card:has(input:checked) .sub {
		color: var(--color-action-strong);
	}
	.card:has(input:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.card:has(input:disabled) {
		cursor: not-allowed;
		opacity: 0.7;
	}
	.title {
		font-weight: 700;
	}
	.sub {
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	/* The template's stages, as long as their share of the weeks before the taper. */
	.strip {
		display: flex;
		gap: 2px;
		height: 1.4rem;
	}
	.strip span {
		min-width: 0;
		border-radius: 3px;
		background: var(--phase);
	}
	@media (max-width: 420px) {
		fieldset {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
