<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { GeneratePlanInput } from '../application/dto';
	import { seasonShapes } from '../application/queries/season-shapes';
	import { PHASES } from './season-chart';

	/**
	 * Everything about a plan that has a sound default, in a drawer: a sheet on phones, a side
	 * panel on wide screens. Escape closes it and the focus returns to the button that opened it.
	 */
	let {
		name = $bindable(),
		start = $bindable(),
		date = $bindable(),
		fast = $bindable(),
		priority = $bindable(),
		periodization = $bindable(),
		usualName,
		aims,
		fitness,
		dated
	}: {
		name: string;
		start: string;
		date: string;
		fast: boolean;
		priority: GeneratePlanInput['goal']['priority'];
		periodization: GeneratePlanInput['periodization'];
		/** Used when the name is left empty. */
		usualName: string;
		/** The goal can also be planned for a finishing time. */
		aims: boolean;
		/** Training without an event: the season's shape is the athlete's to choose. */
		fitness: boolean;
		/** Called when the drawer closes with another goal date than it opened with. */
		dated: () => void;
	} = $props();

	let drawer = $state<HTMLDialogElement>();
	let before = '';
	export function open() {
		before = date;
		drawer?.showModal();
	}

	const PRIORITIES = [
		{ value: 'A', label: 'Biggest goal', taper: 14 },
		{ value: 'B', label: 'Important', taper: 7 },
		{ value: 'C', label: 'Just training', taper: 3 }
	] as const;
	const SHAPES = [
		{ value: 'linear', label: 'Linear' },
		{ value: 'block', label: 'Block' },
		{ value: 'reverse-linear', label: 'Reverse-linear' },
		{ value: 'polarized', label: 'Polarized' },
		{ value: 'pyramidal', label: 'Pyramidal' }
	] as const;
	const FOCUS = {
		base: 'base',
		aerobic: 'aerobic',
		threshold: 'threshold',
		vo2max: 'VO2max',
		race: 'race-specific'
	} as const;
	const stages = Object.fromEntries(seasonShapes().map((shape) => [shape.id, shape.stages]));
</script>

<!-- closedby="any": a backdrop tap closes where supported; Escape and Done close everywhere. -->
<dialog
	class="drawer"
	aria-labelledby="plan-options-heading"
	closedby="any"
	onclose={() => date !== before && dated()}
	bind:this={drawer}
>
	<form method="dialog">
		<h2 id="plan-options-heading">Options</h2>
		{#if aims}
			<fieldset>
				<legend>Aim</legend>
				<label class="card">
					<input type="radio" name="aim" value={false} bind:group={fast} />
					<span class="title">Finish</span>
				</label>
				<label class="card">
					<input type="radio" name="aim" value={true} bind:group={fast} />
					<span class="title">Go for a time</span>
				</label>
			</fieldset>
		{/if}
		<label>
			Goal name
			<input maxlength="100" placeholder={usualName} bind:value={name} />
		</label>
		<div class="dates">
			<label>Start date <input type="date" required bind:value={start} /></label>
			<label>Goal date <input type="date" bind:value={date} /></label>
		</div>
		{#if fitness}
			<fieldset>
				<legend>Importance</legend>
				{#each PRIORITIES as option (option.value)}
					<label class="card">
						<input type="radio" name="priority" value={option.value} bind:group={priority} />
						<span class="title">{option.label}</span>
						<span class="sub">{option.taper}-day taper</span>
					</label>
				{/each}
			</fieldset>
			<fieldset>
				<legend>Season shape</legend>
				{#each SHAPES as option (option.value)}
					<label class="card">
						<input
							type="radio"
							name="periodization"
							value={option.value}
							bind:group={periodization}
						/>
						<span class="title">{option.label}</span>
						<span class="strip" aria-hidden="true">
							{#each stages[option.value] as stage, index (index)}
								<span style:flex={stage.share} style:background={PHASES[stage.phase].color}></span>
							{/each}
						</span>
						<span class="sub">
							{stages[option.value]
								.map((stage) => `${Math.round(stage.share * 100)}% ${FOCUS[stage.focus]}`)
								.join(', ')}
						</span>
					</label>
				{/each}
			</fieldset>
		{/if}
		<button>Done</button>
	</form>
</dialog>

<style>
	.drawer {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		max-height: 88dvh;
		margin: auto 0 0;
		padding: 1.25rem 1.25rem max(1.25rem, env(safe-area-inset-bottom));
		border: 0;
		border-radius: 1.5rem 1.5rem 0 0;
		background: var(--color-surface);
		color: var(--color-text);
	}
	.drawer::backdrop {
		background: var(--color-shadow);
	}
	form {
		display: grid;
		gap: 1.25rem;
	}
	h2 {
		margin: 0;
	}
	form > label,
	.dates label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
	}
	.dates {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
		gap: 0.75rem;
	}
	input {
		width: 100%;
		min-width: 0;
		min-height: 2.75rem;
		background: var(--color-surface);
		color: inherit;
	}
	fieldset {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
		gap: 0.5rem;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: 0.35rem;
		padding: 0;
		font-weight: 600;
	}
	/* The whole card is the radio's label; checked and focus show on it. */
	.card {
		position: relative;
		display: grid;
		align-content: safe center;
		gap: 0.3rem;
		min-height: 2.75rem;
		padding: 0.6rem 0.75rem;
		border: 1.5px solid var(--color-control-border);
		border-radius: 0.75rem;
		cursor: pointer;
	}
	.card input {
		position: absolute;
		inset: 0;
		width: auto;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.card:has(:checked) {
		border-color: var(--accent);
		box-shadow: inset 0 0 0 1.5px var(--accent);
	}
	.card:has(:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.title {
		font-weight: 650;
	}
	.sub {
		color: var(--color-muted);
		font-size: 0.875rem;
	}
	/* The shape's stages, as long as their share of the weeks before the taper. */
	.strip {
		display: flex;
		gap: 2px;
		height: 0.9rem;
	}
	.strip span {
		min-width: 0;
		border-radius: 3px;
	}
	button {
		min-height: 3rem;
		border-radius: 0.9rem;
		background: var(--accent);
		color: var(--on-accent);
	}
	@media (min-width: 720px) {
		.drawer {
			width: 26rem;
			height: 100%;
			max-height: none;
			margin: 0 0 0 auto;
			border-radius: 1.5rem 0 0 1.5rem;
		}
	}
</style>
