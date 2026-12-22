<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Plan creation mode dispatcher (GB 0.3 / GB 4.3).
	 * The athlete explicitly chooses legacy or goal-based coaching before
	 * creating a plan. Legacy remains the default during first rollout.
	 * Mode switching later creates a replacement plan with `replaces`.
	 */
	import type { Result } from '$lib/shared-kernel/types';
	import type {
		GeneratePlanInput,
		PlanningEvidence,
		PlanPreviewDto,
		PlanningMode,
		GoalTemplate,
		GoalRequirements,
		GoalAvailableDay
	} from '../application/dto';
	import type { GoalPlanPreview } from '../application/use-cases/GoalPlan';
	import type { GoalFormCurrent, GoalFormInput } from './GoalForm.svelte';
	import PlanModeSelect from './PlanModeSelect.svelte';
	import LegacyPlanForm from './LegacyPlanForm.svelte';
	import GoalForm from './GoalForm.svelte';

	/** The saved plan a change starts from: its goal, days and season shape. */
	type CurrentPlan = Readonly<{
		id: string;
		goal: GeneratePlanInput['goal'];
		availability: GeneratePlanInput['availability'];
		periodization: GeneratePlanInput['periodization'];
		planningMode?: PlanningMode;
		startDate: string;
		timeZone?: string;
		goalDays?: readonly GoalAvailableDay[];
		goalRequirements?: GoalRequirements;
		goalTemplateId?: string;
	}>;

	let {
		create,
		preview = null,
		history = null,
		current = null,
		suggested = [],
		createGoal = null,
		previewGoal = null,
		goalTemplates = []
	}: {
		create: (input: GeneratePlanInput) => Promise<Result<void>>;
		preview?: ((input: GeneratePlanInput) => Promise<Result<PlanPreviewDto>>) | null;
		history: readonly PlanningEvidence[] | null;
		current?: CurrentPlan | null;
		suggested?: GeneratePlanInput['availability'];
		/** Goal-based plan creation (GB 4.3). Null when not yet wired in composition. */
		createGoal?: ((input: GoalFormInput) => Promise<Result<string>>) | null;
		/** Goal-based read-only preview (GB 3.3). Null when not yet wired. */
		previewGoal?: ((input: GoalFormInput) => Promise<Result<GoalPlanPreview>>) | null;
		/** Owner-approved goal templates for the goal form. */
		goalTemplates?: readonly GoalTemplate[];
	} = $props();

	// Legacy remains the rollout default; goal-based is opt-in.
	// When changing an existing plan, the mode is not switched in place.
	let mode = $state<PlanningMode>('legacy');
	let saving = $state(false);

	// Goal-based use cases are wired through composition. Until then, show
	// an honest unavailable state rather than a broken form.
	const goalWired = $derived(
		createGoal !== null && previewGoal !== null && goalTemplates.length > 0
	);

	/** The saved goal-directed plan as the goal form's starting point, when there is one. */
	const goalCurrent = $derived.by((): GoalFormCurrent | null => {
		if (current?.planningMode !== 'goal-directed' || !current.goalRequirements) return null;
		return {
			id: current.id,
			goalName: current.goal.name,
			templateId: current.goalTemplateId ?? '',
			startDate: current.startDate,
			goalDate: current.goal.date,
			timeZone: current.timeZone ?? 'UTC',
			days: current.goalDays ?? [],
			goal: current.goalRequirements
		};
	});
</script>

<div class="plan-create">
	{#if !current}
		<PlanModeSelect bind:mode disabled={saving} />
	{/if}

	{#snippet goalUnavailable()}
		<fieldset class="block">
			<legend>Goal-based coaching</legend>
			<p role="status">Not available — the goal-based composition is not wired in this build.</p>
		</fieldset>
	{/snippet}

	{#if current?.planningMode === 'goal-directed'}
		{#if goalWired && goalCurrent}
			<GoalForm
				preview={previewGoal!}
				create={createGoal!}
				templates={goalTemplates}
				current={goalCurrent}
			/>
		{:else}
			{@render goalUnavailable()}
		{/if}
	{:else if mode === 'legacy' || current}
		<LegacyPlanForm {create} {preview} {history} {current} {suggested} />
	{:else if goalWired}
		<GoalForm preview={previewGoal!} create={createGoal!} templates={goalTemplates} />
	{:else}
		{@render goalUnavailable()}
	{/if}
</div>

<style>
	.plan-create {
		display: grid;
		gap: 1rem;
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
	[role='status'] {
		margin: 0;
		font-weight: 600;
	}
</style>
