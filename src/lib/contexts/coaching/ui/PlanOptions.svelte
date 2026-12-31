<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import type { GeneratePlanInput } from '../application/dto';
	import { seasonShapes } from '../application/queries/season-shapes';
	import { PHASES } from './season-chart';
	import { messages } from './messages';

	/**
	 * Everything about a plan that has a sound default, in a sheet.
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
		/** The name of the goal. */
		name: string;
		/** The first day of the plan. */
		start: string;
		/** The day of the goal. */
		date: string;
		/** True when the athlete wants a good time, false to just finish. */
		fast: boolean;
		/** How important the goal is. */
		priority: GeneratePlanInput['goal']['priority'];
		/** How the season builds up. */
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

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** Whether the sheet is open. */
	let shown = $state(false);
	/** The goal date when the sheet opened. */
	let before = '';
	/** Opens the sheet. */
	export function open() {
		before = date;
		shown = true;
	}

	/** How important a goal can be, and how many days of rest it gets before it. */
	const PRIORITIES = $derived([
		{ value: 'A', label: m.priority_a, taper: 14 },
		{ value: 'B', label: m.priority_b, taper: 7 },
		{ value: 'C', label: m.priority_c, taper: 3 }
	] as const);
	/** The ways a season can build up. */
	const SHAPES = $derived([
		{ value: 'linear', label: m.shape_linear },
		{ value: 'block', label: m.shape_block },
		{ value: 'reverse-linear', label: m.shape_reverse },
		{ value: 'polarized', label: m.shape_polarized },
		{ value: 'pyramidal', label: m.shape_pyramidal }
	] as const);
	/** The names of the stages on screen. */
	const FOCUS = $derived({
		base: m.focus_base,
		aerobic: m.focus_aerobic,
		threshold: m.focus_threshold,
		vo2max: m.focus_vo2max,
		race: m.focus_race
	} as const);
	/** The stages of each way to build up. */
	const stages = Object.fromEntries(seasonShapes().map((shape) => [shape.id, shape.stages]));
</script>

<Sheet title={m.options} bind:open={shown} onclose={() => date !== before && dated()}>
	<form method="dialog">
		{#if aims}
			<fieldset>
				<legend>{m.aim}</legend>
				<label class="card">
					<input type="radio" name="aim" value={false} bind:group={fast} />
					<span class="title">{m.finish}</span>
				</label>
				<label class="card">
					<input type="radio" name="aim" value={true} bind:group={fast} />
					<span class="title">{m.go_for_time}</span>
				</label>
			</fieldset>
		{/if}
		<label>
			{m.goal_name}
			<input maxlength="100" placeholder={usualName} bind:value={name} />
		</label>
		<div class="dates">
			<label>{m.start_date} <input type="date" required bind:value={start} /></label>
			<label>{m.goal_date} <input type="date" bind:value={date} /></label>
		</div>
		{#if fitness}
			<fieldset>
				<legend>{m.importance}</legend>
				{#each PRIORITIES as option (option.value)}
					<label class="card">
						<input type="radio" name="priority" value={option.value} bind:group={priority} />
						<span class="title">{option.label}</span>
						<span class="sub">{m.taper_days(option.taper)}</span>
					</label>
				{/each}
			</fieldset>
			<fieldset>
				<legend>{m.season_shape}</legend>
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
								.map((stage) => m.shape_stage(Math.round(stage.share * 100), FOCUS[stage.focus]))
								.join(', ')}
						</span>
					</label>
				{/each}
			</fieldset>
		{/if}
		<button class="go">{m.done}</button>
	</form>
</Sheet>

<style>
	form {
		display: grid;
		gap: 1.25rem;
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
		border-color: var(--color-text);
		box-shadow: inset 0 0 0 1.5px var(--color-text);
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
</style>
