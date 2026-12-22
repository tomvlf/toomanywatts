<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { PlanningMode } from '../application/dto';

	let {
		mode = $bindable('legacy'),
		disabled = false
	}: {
		mode?: PlanningMode;
		disabled?: boolean;
	} = $props();
</script>

<fieldset class="mode-select" {disabled}>
	<legend>Coaching mode</legend>
	<div class="cards">
		<label class="card">
			<input type="radio" name="planningMode" value="legacy" bind:group={mode} />
			<span class="title">General fitness</span>
			<span class="sub">Set available minutes per day; the coach fills them with workouts.</span>
		</label>
		<label class="card">
			<input type="radio" name="planningMode" value="goal-directed" bind:group={mode} />
			<span class="title">Goal-based coaching</span>
			<span class="sub">Pick a goal and weekdays; the coach derives duration and intensity.</span>
		</label>
	</div>
</fieldset>

<style>
	.mode-select {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.mode-select > legend {
		padding: 0 0.35rem;
		font-weight: 700;
		font-size: 1.05rem;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: 0.5rem;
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
		display: grid;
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
</style>
