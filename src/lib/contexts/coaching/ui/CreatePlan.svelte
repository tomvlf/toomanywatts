<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Plan creation mode dispatcher (GB 0.3 / GB 4.3).
	 * The athlete explicitly chooses legacy or goal-based coaching before
	 * creating a plan. Legacy remains the default during first rollout.
	 * Mode switching later creates a replacement plan with `replaces`.
	 */
	import type { Result } from '$lib/shared-kernel/types';
	import type { GeneratePlanInput, PlanningEvidence, PlanPreviewDto, PlanningMode } from '../application/dto';
	import PlanModeSelect from './PlanModeSelect.svelte';
	import LegacyPlanForm from './LegacyPlanForm.svelte';
	import GoalForm from './GoalForm.svelte';

	/** The saved plan a change starts from: its goal, days and season shape. */
	type CurrentPlan = Readonly<{
		id: string;
		goal: GeneratePlanInput['goal'];
		availability: GeneratePlanInput['availability'];
		periodization: GeneratePlanInput['periodization'];
	}>;

	let {
		create,
		preview = null,
		history = null,
		current = null,
		suggested = []
	}: {
		create: (input: GeneratePlanInput) => Promise<Result<void>>;
		preview?: ((input: GeneratePlanInput) => Promise<Result<PlanPreviewDto>>) | null;
		history: readonly PlanningEvidence[] | null;
		current?: CurrentPlan | null;
		suggested?: GeneratePlanInput['availability'];
	} = $props();

	// Legacy remains the rollout default; goal-based is opt-in.
	// When changing an existing plan, the mode is not switched in place.
	let mode = $state<PlanningMode>('legacy');
	let saving = $state(false);
</script>

<div class="plan-create">
	{#if !current}
		<PlanModeSelect bind:mode disabled={saving} />
	{/if}

	{#if mode === 'legacy' || current}
		<LegacyPlanForm {create} {preview} {history} {current} {suggested} />
	{:else}
		<GoalForm disabled={saving} />
	{/if}
</div>

<style>
	.plan-create {
		display: grid;
		gap: 1rem;
	}
</style>
