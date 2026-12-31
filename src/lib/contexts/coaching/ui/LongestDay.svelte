<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { weekDays } from './weekdays';
	import { messages } from './messages';

	/**
	 * The day of the week that can be the longest: none, or one of the chosen days, as pills.
	 * The coach plans the week's longest session on the marked day.
	 */
	let {
		chosen,
		longest = $bindable()
	}: {
		/** Chosen weekdays, 0 = Sunday. */
		chosen: readonly number[];
		/** The weekday that can be the longest; null when the coach decides. */
		longest: number | null;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The chosen days in the order of the week. */
	const days = $derived(weekDays().filter((day) => chosen.includes(day.weekday)));
	/** Picks the marked day, or none. */
	const pick = (weekday: number | null) => () => (longest = weekday);
</script>

<fieldset class="longest">
	<legend>{m.longest_day}</legend>
	<label>
		<input type="radio" name="longest-day" checked={longest === null} onclick={pick(null)} />
		{m.none}
	</label>
	{#each days as { label, short, weekday } (weekday)}
		<label>
			<input
				type="radio"
				name="longest-day"
				aria-label={label}
				checked={longest === weekday}
				onclick={pick(weekday)}
			/>
			{short}
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-right: 0.35rem;
		padding: 0;
		font-weight: 600;
	}
	/* Each day is a pill; the radio covers it, so the whole pill is the target. */
	label {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0 0.6rem;
		border: 1.5px solid var(--color-control-border);
		border-radius: 99px;
		cursor: pointer;
		font-size: 0.9rem;
	}
	input[type='radio'] {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	label:has(:checked) {
		border-color: var(--color-text);
		background: var(--color-text);
		color: var(--color-surface);
	}
	label:has(:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
</style>
