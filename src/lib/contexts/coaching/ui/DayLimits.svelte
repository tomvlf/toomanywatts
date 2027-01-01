<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { SportId } from '$lib/shared-kernel/sports';
	import { unitWords } from '$lib/shared-kernel/locale';
	import SportGlyph from './SportGlyph.svelte';
	import type { PlanSportOption } from './plan-sports';
	import { weekDays } from './weekdays';
	import { messages } from './messages';

	/** The most minutes and the sport of each chosen day; the coach never plans more. */
	let {
		chosen,
		sports,
		minutes = $bindable(),
		sport = $bindable()
	}: {
		/** Chosen weekdays, 0 = Sunday. */
		chosen: readonly number[];
		/** The sports to choose from. */
		sports: readonly PlanSportOption[];
		/** The most minutes for each day. */
		minutes: Record<number, number | null>;
		/** The sport for each day. */
		sport: Record<number, SportId>;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The chosen days with their names on screen. */
	const days = $derived(weekDays().filter((day) => chosen.includes(day.weekday)));

	/** One press adds or takes away this many minutes. */
	const STEP = 15;
	/** The most minutes in a day: 24 hours. */
	const LIMIT = 1440;
	/** To the next quarter up or down, so a typed 50 becomes 60 or 45. */
	const nudge = (weekday: number, by: 1 | -1) => {
		const now = minutes[weekday] ?? 0;
		const quarters = by > 0 ? Math.floor(now / STEP) + 1 : Math.ceil(now / STEP) - 1;
		minutes[weekday] = Math.min(LIMIT, Math.max(STEP, quarters * STEP));
	};
</script>

<ul aria-label={m.most_time_per_day}>
	{#each days as { label, short, weekday } (weekday)}
		<li>
			<span class="day">{short}</span>
			<span class="minutes">
				<button
					type="button"
					aria-label={m.minutes_less(label)}
					disabled={(minutes[weekday] ?? 0) <= STEP}
					onclick={() => nudge(weekday, -1)}
				>
					−
				</button>
				<label>
					<input
						type="number"
						inputmode="numeric"
						min="1"
						max={LIMIT}
						aria-label={m.most_minutes(label)}
						bind:value={minutes[weekday]}
					/>
					{unitWords().minute}
				</label>
				<button
					type="button"
					aria-label={m.minutes_more(label)}
					disabled={(minutes[weekday] ?? 0) >= LIMIT}
					onclick={() => nudge(weekday, 1)}
				>
					+
				</button>
			</span>
			<fieldset>
				<legend class="visually-hidden">{m.day_sport(label)}</legend>
				{#each sports as option (option.value)}
					<label title={option.label}>
						<input
							type="radio"
							name={`sport-${weekday}`}
							value={option.value}
							bind:group={sport[weekday]}
						/>
						<SportGlyph sport={option.value} />
						<span class="name">{option.label}</span>
					</label>
				{/each}
			</fieldset>
		</li>
	{/each}
</ul>

<style>
	ul {
		container-type: inline-size;
		display: grid;
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: 2.4rem 1fr auto;
		align-items: center;
		gap: 0.4rem;
	}
	.day {
		font-weight: 650;
	}
	.minutes {
		display: flex;
		align-items: center;
		gap: 0.15rem;
	}
	.minutes label {
		white-space: nowrap;
	}
	.minutes button {
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: inherit;
		font-size: 1.4rem;
		line-height: 1;
	}
	.minutes button:hover:not(:disabled) {
		background: var(--color-surface-sunken);
	}
	.minutes button:disabled {
		color: var(--color-muted);
		opacity: 0.55;
		cursor: default;
	}
	input[type='number'] {
		width: 3.4rem;
		min-height: 2.5rem;
		padding: 0 0.25rem;
		background: var(--color-surface);
		color: inherit;
		text-align: center;
		font-variant-numeric: tabular-nums;
		appearance: textfield;
	}
	input[type='number']::-webkit-inner-spin-button {
		appearance: none;
	}
	fieldset {
		display: flex;
		gap: 0.25rem;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	/* Each sport is a pill; the radio covers it, so the whole pill is the target. */
	fieldset label {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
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
	fieldset label:has(:checked) {
		border-color: var(--color-text);
		background: var(--color-text);
		color: var(--color-surface);
	}
	fieldset label:has(:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	/* Narrow rows keep the sport's glyph; its name stays for assistive technology. */
	@container (max-width: 25rem) {
		.name {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		fieldset label {
			padding: 0;
		}
	}
	@container (max-width: 22rem) {
		li {
			gap: 0.25rem;
		}
		.minutes {
			gap: 0;
		}
		.minutes button {
			width: 2.25rem;
		}
	}
	@container (max-width: 18rem) {
		li {
			grid-template-columns: 2rem 1fr auto;
			gap: 0;
		}
		.minutes button {
			width: 1.75rem;
		}
		input[type='number'] {
			width: 2.9rem;
		}
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
