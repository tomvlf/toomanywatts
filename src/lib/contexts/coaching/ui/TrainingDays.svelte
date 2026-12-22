<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { PlanSportOption } from './plan-sports';
	import SportGlyph from './SportGlyph.svelte';

	/**
	 * The week as seven rows: minutes per day (empty is a day off) and the sport for that day.
	 * The bar under each row is the day's minutes drawn to one scale, so the week's shape is
	 * visible at a glance; the number in the field is the value, the bar only repeats it.
	 */
	let {
		days,
		sports,
		minutes = $bindable(),
		sport = $bindable(),
		disabled = false
	}: {
		days: readonly { label: string; weekday: number }[];
		sports: readonly PlanSportOption[];
		minutes: Partial<Record<number, number | null>>;
		sport: Record<number, SportId>;
		disabled?: boolean;
	} = $props();

	const valueOf = (weekday: number) => {
		const value = minutes[weekday];
		return typeof value === 'number' && value > 0 ? value : null;
	};
	// At least three hours wide, so one short day never fills the bar.
	const scale = $derived(Math.max(180, ...days.map((day) => valueOf(day.weekday) ?? 0)));
	const total = $derived(days.reduce((sum, day) => sum + (valueOf(day.weekday) ?? 0), 0));
	const count = $derived(days.filter((day) => valueOf(day.weekday) !== null).length);
</script>

<ol class="days">
	{#each days as day (day.weekday)}
		{@const value = valueOf(day.weekday)}
		<li class:off={value === null}>
			<label class="minutes">
				<span class="day">{day.label}</span>
				<input
					name={`day-${day.weekday}`}
					type="number"
					inputmode="numeric"
					min="1"
					max="1440"
					placeholder="off"
					bind:value={minutes[day.weekday]}
					{disabled}
				/>
			</label>
			<fieldset class="sport" {disabled}>
				<legend class="visually-hidden">{day.label} sport</legend>
				{#each sports as option (option.value)}
					<label>
						<input
							type="radio"
							name={`sport-${day.weekday}`}
							value={option.value}
							bind:group={sport[day.weekday]}
						/>
						<SportGlyph sport={option.value} />
						<span class="name">{option.label}</span>
					</label>
				{/each}
			</fieldset>
			<span class="bar" aria-hidden="true">
				<span style:width={`${((value ?? 0) / scale) * 100}%`}></span>
			</span>
		</li>
	{/each}
</ol>
<p class="total" aria-live="polite">
	{count ? `Up to ${total} min a week on ${count} ${count === 1 ? 'day' : 'days'}` : 'No days yet'}
</p>

<style>
	.days {
		container-type: inline-size;
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.2rem 0.5rem;
	}
	.minutes {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 5rem;
		align-items: center;
		gap: 0.5rem;
	}
	.day {
		font-weight: 650;
	}
	.off .day {
		color: var(--color-muted);
		font-weight: 500;
	}
	input[type='number'] {
		min-width: 0;
		min-height: 2.5rem;
		font: inherit;
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
	.sport {
		display: flex;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	/* Each sport is a pill; the radio covers it, so the whole pill is the target. */
	.sport label {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 2.75rem;
		min-width: 2.75rem;
		justify-content: center;
		padding: 0 0.6rem;
		border: 1.5px solid var(--color-control-border);
		border-radius: 999px;
		background: var(--color-surface);
		cursor: pointer;
		font-size: 0.9rem;
	}
	.sport input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.sport label:has(input:checked) {
		border-color: var(--action);
		background: var(--color-action-soft);
		color: var(--color-action-strong);
		font-weight: 650;
	}
	.sport label:has(input:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.sport:disabled label {
		cursor: not-allowed;
		opacity: 0.7;
	}
	.off .sport label:not(:has(input:checked)) {
		color: var(--color-muted);
	}
	/* On a day off the chosen sport is only kept for later: outlined, not filled. */
	.off .sport label:has(input:checked) {
		border-style: dashed;
		background: var(--color-surface);
	}
	.bar {
		grid-column: 1 / -1;
		height: 0.3rem;
		border-radius: 999px;
		background: var(--color-surface-sunken);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--action);
		transition: width 160ms ease-out;
	}
	@media (prefers-reduced-motion: reduce) {
		.bar span {
			transition: none;
		}
	}
	.total {
		margin: 0.4rem 0 0;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	/* Narrow rows keep the sport's glyph; its name stays for assistive technology. */
	@container (max-width: 22rem) {
		.sport .name {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.sport label {
			padding: 0;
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
