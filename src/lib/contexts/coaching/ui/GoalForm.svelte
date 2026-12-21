<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Goal-based plan form seam (GB 4.3). Placeholder until the goal domain
	 * services and use cases land in fases 1–4. The mode dispatcher renders
	 * this component when the athlete picks goal-based coaching; it shows a
	 * clear unavailable state rather than a broken form.
	 */
	let { disabled = false }: { disabled?: boolean } = $props();
</script>

<fieldset class="block" {disabled}>
	<legend>Goal-based coaching</legend>
	<p class="hint">
		Goal-based coaching is being built. Pick a structured goal, your available weekdays and a
		goal date — no minutes needed. The coach will propose session duration, intensity and
		workouts, and show required vs demonstrated capacity before you save.
	</p>
	<p role="status">Not yet available — check back after the next update.</p>
</fieldset>

<style>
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
	[role='status'] {
		margin: 0;
		font-weight: 600;
	}
</style>
