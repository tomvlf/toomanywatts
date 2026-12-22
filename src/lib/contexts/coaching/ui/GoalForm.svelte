<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Goal-based plan form (GB 4.3).
	 *
	 * Days-only input: the athlete picks an approved goal template explicitly,
	 * a goal name, start date, goal date, timezone and recurring weekdays — no
	 * minutes are entered. The template supplies the sport and the required
	 * capacity; the coach derives duration and intensity from the goal
	 * trajectory and 56-day history. A read-only preview shows required vs
	 * demonstrated vs projected capacity and gaps before saving.
	 *
	 * Follows docs/DESIGN.md: keyboard, focus, reduced-motion, AA, >=16px targets.
	 */
	import type { Result } from '$lib/shared-kernel/types';
	import type {
		GoalRequirements,
		GoalAvailableDay,
		GoalPlanPreview,
		GoalTemplate
	} from '../application/dto';
	import GoalAssessmentView from './GoalAssessmentView.svelte';

	let {
		preview,
		create,
		templates,
		current = null
	}: {
		/** Read-only preview: returns assessment + proposed sessions. Saves nothing. */
		preview: (input: GoalFormInput) => Promise<Result<GoalPlanPreview>>;
		/** Create and save the goal-based plan. */
		create: (input: GoalFormInput) => Promise<Result<string>>;
		/** Every owner-approved goal template, in stable order. */
		templates: readonly GoalTemplate[];
		/** A saved goal-directed plan to change; saving creates a replacement plan. */
		current?: GoalFormCurrent | null;
	} = $props();

	/** A saved goal-directed plan the form starts from when changing it. */
	export type GoalFormCurrent = Readonly<{
		id: string;
		goalName: string;
		templateId: string;
		startDate: string;
		goalDate: string;
		timeZone: string;
		days: readonly GoalAvailableDay[];
		goal: GoalRequirements;
	}>;

	/** Form input passed to the use cases. */
	export type GoalFormInput = Readonly<{
		goalName: string;
		templateId: string;
		goal: GoalRequirements;
		startDate: string;
		goalDate: string;
		timeZone: string;
		days: readonly GoalAvailableDay[];
		/** The plan this one replaces after a mode switch; the old plan stays saved. */
		replaces?: string;
	}>;

	import { SvelteSet } from 'svelte/reactivity';

	const days = [
		{ label: 'Monday', weekday: 1 },
		{ label: 'Tuesday', weekday: 2 },
		{ label: 'Wednesday', weekday: 3 },
		{ label: 'Thursday', weekday: 4 },
		{ label: 'Friday', weekday: 5 },
		{ label: 'Saturday', weekday: 6 },
		{ label: 'Sunday', weekday: 0 }
	];

	const surfaceOptions = [
		{ value: 'road', label: 'Road' },
		{ value: 'gravel', label: 'Gravel' },
		{ value: 'mtb', label: 'Mountain bike' }
	] as const;

	const terrainOptions = [
		{ value: 'flat', label: 'Flat' },
		{ value: 'rolling', label: 'Rolling' },
		{ value: 'mountain', label: 'Mountain' }
	] as const;

	// Detect the athlete's IANA timezone; fall back to UTC with an explicit note.
	const detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

	const isoDay = (offset: number) =>
		new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

	let saving = $state(false);
	let previewing = $state(false);
	let error = $state('');
	let goalName = $state('');
	let templateId = $state('');
	let targetElevationM = $state<number | null>(null);
	let surface = $state<'road' | 'gravel' | 'mtb' | null>('road');
	let terrain = $state<'flat' | 'rolling' | 'mountain' | null>('rolling');
	let startDate = $state(isoDay(0));
	let goalDate = $state(isoDay(90));
	let timeZone = $state(detectedZone);
	let selectedDays = new SvelteSet<number>([2, 4, 6]);
	let initialized = $state(false);

	let previewResult = $state<GoalPlanPreview | null>(null);

	const selectedTemplate = $derived(templates.find((t) => t.id === templateId) ?? null);

	// Initialize once: from the saved plan when changing it, otherwise default to
	// the first approved template once the asynchronous list arrives.
	$effect(() => {
		if (initialized) return;
		if (current) {
			initialized = true;
			goalName = current.goalName;
			templateId = current.templateId || templates[0]?.id || '';
			targetElevationM = current.goal.targetElevationM;
			surface = current.goal.surface ?? 'road';
			terrain = current.goal.terrain ?? 'rolling';
			startDate = current.startDate;
			goalDate = current.goalDate;
			timeZone = current.timeZone;
			selectedDays.clear();
			for (const day of current.days) selectedDays.add(day.weekday);
		} else if (templates.length > 0) {
			initialized = true;
			templateId = templates[0]!.id;
		}
	});

	const selectedDayList = $derived(
		days
			.filter((d) => selectedDays.has(d.weekday))
			.map((d) => ({
				weekday: d.weekday,
				sport: current?.days.find((c) => c.weekday === d.weekday)?.sport ?? selectedTemplate?.sport
			}))
	);

	function toggleDay(weekday: number) {
		if (selectedDays.has(weekday)) selectedDays.delete(weekday);
		else selectedDays.add(weekday);
		previewResult = null;
	}

	function buildInput(): GoalFormInput {
		return {
			goalName: goalName.trim(),
			templateId,
			goal: {
				sport: selectedTemplate?.sport ?? 'ride',
				targetElevationM,
				surface,
				terrain
			},
			startDate,
			goalDate,
			timeZone,
			days: selectedDayList,
			...(current ? { replaces: current.id } : {})
		};
	}

	function validate(): string | null {
		if (!goalName.trim()) return 'Enter a goal name.';
		if (!selectedTemplate) return 'Choose a goal template.';
		if (selectedDays.size === 0) return 'Select at least one weekday.';
		if (!startDate || !goalDate) return 'Enter a start date and goal date.';
		if (goalDate <= startDate) return 'The goal date must be after the start date.';
		if (!timeZone) return 'Enter your timezone (e.g. Europe/Amsterdam).';
		return null;
	}

	async function runPreview() {
		const invalid = validate();
		if (invalid) { error = invalid; return; }
		previewing = true;
		error = '';
		try {
			const result = await preview(buildInput());
			if (result.ok) {
				previewResult = result.value;
				error = '';
			} else {
				error = result.error;
				previewResult = null;
			}
		} catch (cause) {
			error = `Preview failed: ${String(cause)}`;
		} finally {
			previewing = false;
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		const invalid = validate();
		if (invalid) { error = invalid; return; }
		saving = true;
		error = '';
		try {
			const result = await create(buildInput());
			if (!result.ok) error = result.error;
		} catch (cause) {
			error = `Couldn't save the plan. Refresh before trying again. ${String(cause)}`;
		} finally {
			saving = false;
		}
	}
</script>

<form onsubmit={submit}>
	<div class="layout">
		<div class="controls">
			<fieldset class="block" disabled={saving || previewing}>
				<legend>Goal</legend>
				<div class="fields">
					<label class="wide">
						Goal name
						<input name="goalName" required maxlength="100" bind:value={goalName} placeholder="e.g. Gran Fondo Sportive" />
					</label>
					<label class="wide">
						Goal template
						<select bind:value={templateId}>
							{#each templates as template (template.id)}
								<option value={template.id}>{template.name}</option>
							{/each}
						</select>
						{#if selectedTemplate}
							<span class="hint">
								Sport: {selectedTemplate.sport}. Target: {selectedTemplate.required.weeklyMinutes}
								min/week, longest session {selectedTemplate.required.longestSessionMinutes} min.{selectedTemplate.stages > 1
									? ` ${selectedTemplate.stages} consecutive stages — hard sessions land on consecutive days.`
									: ''}
							</span>
						{/if}
					</label>
					<label>
						Target elevation (m)
						<input type="number" min="0" max="10000" bind:value={targetElevationM} placeholder="1500" />
					</label>
					<label>
						Surface
						<select bind:value={surface}>
							<option value={null}>Any</option>
							{#each surfaceOptions as option (option.value)}
								<option value={option.value}>{option.label}</option>
							{/each}
						</select>
					</label>
					<label>
						Terrain
						<select bind:value={terrain}>
							<option value={null}>Any</option>
							{#each terrainOptions as option (option.value)}
								<option value={option.value}>{option.label}</option>
							{/each}
						</select>
					</label>
				</div>
			</fieldset>

			<fieldset class="block" disabled={saving || previewing}>
				<legend>Schedule</legend>
				<div class="fields">
					<label>
						Start date
						<input name="startDate" type="date" required bind:value={startDate} />
					</label>
					<label>
						Goal date
						<input name="goalDate" type="date" required bind:value={goalDate} />
					</label>
					<label class="wide">
						Timezone (IANA)
						<input name="timeZone" required bind:value={timeZone} placeholder="Europe/Amsterdam" />
						<span class="hint">Detected: {detectedZone}. Used for weekday and day-boundary calculation.</span>
					</label>
				</div>
			</fieldset>

			<fieldset class="block" disabled={saving || previewing}>
				<legend>Available weekdays</legend>
				<p class="hint">Pick the days you can train. The coach derives duration and intensity — no minutes needed.</p>
				<div class="day-toggles">
					{#each days as day (day.weekday)}
						<label class="day-toggle" class:active={selectedDays.has(day.weekday)}>
							<input
								type="checkbox"
								checked={selectedDays.has(day.weekday)}
								onchange={() => toggleDay(day.weekday)}
							/>
							<span>{day.label.slice(0, 3)}</span>
						</label>
					{/each}
				</div>
			</fieldset>

			{#if current}
				<p class="hint">
					Saving creates a new goal plan that replaces this one; the old plan stays saved.
				</p>
			{/if}
			<div class="actions">
				<button type="button" onclick={runPreview} disabled={saving || previewing}>
					{previewing ? 'Assessing…' : 'Preview assessment'}
				</button>
				<button type="submit" disabled={saving || previewing || !previewResult}>
					{saving ? 'Creating…' : 'Create goal plan'}
				</button>
			</div>
			{#if error}<p role="alert">{error}</p>{/if}
		</div>

		{#if previewResult}
			<div class="preview">
				<GoalAssessmentView assessment={previewResult.assessment} sessions={previewResult.sessions} emptySlots={previewResult.emptySlots} />
			</div>
		{/if}
	</div>
</form>

<style>
	form {
		container-type: inline-size;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}
	.controls {
		display: grid;
		gap: 1rem;
		min-width: 0;
	}
	@container (min-width: 56rem) {
		.layout {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: start;
		}
		.preview {
			grid-column: 2;
			grid-row: 1;
			position: sticky;
			top: 1rem;
		}
		.controls {
			grid-column: 1;
			grid-row: 1;
		}
	}
	fieldset {
		min-width: 0;
		margin: 0;
	}
	.block {
		display: grid;
		gap: 0.9rem;
		padding: 0.9rem 1rem 1rem;
		border: 1px solid var(--color-rule);
		border-radius: 0.75rem;
	}
	.block > legend {
		padding: 0 0.35rem;
		font-weight: 700;
		font-size: 1.05rem;
	}
	.hint {
		margin: 0;
		font-size: 0.9rem;
		color: var(--color-muted);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
		gap: 0.75rem;
	}
	.fields .wide {
		grid-column: 1 / -1;
	}
	label {
		display: grid;
		gap: 0.25rem;
	}
	input, select {
		min-width: 0;
		min-height: 2.5rem;
		font: inherit;
	}
	.day-toggles {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.day-toggle {
		position: relative;
		display: grid;
		place-items: center;
		min-width: 3rem;
		min-height: 3rem;
		padding: 0.5rem;
		border: 1.5px solid var(--color-control-border);
		border-radius: 10px;
		background: var(--color-surface);
		cursor: pointer;
		font-weight: 600;
	}
	.day-toggle input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.day-toggle.active {
		border-color: var(--action);
		box-shadow: inset 0 0 0 2px var(--action);
		background: var(--color-action-soft);
		color: var(--color-action-strong);
	}
	.day-toggle:has(input:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		flex-wrap: wrap;
	}
	button {
		min-height: 3rem;
	}
	[role='alert'] {
		overflow-wrap: anywhere;
	}
</style>
