<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatClock } from '$lib/shared-kernel/units';
	import type { RangeSummary } from '../../application/queries/activity-streams';
	import { messages } from '../messages';

	/** The span selected on the timeline, summarized from its samples in the worker. */
	let {
		range,
		watts,
		strokes = false
	}: {
		/** The numbers of the span. */
		range: RangeSummary;
		/** Whether this sport is measured in watts. */
		watts: boolean;
		/** Whether the cadence counts strokes, as in rowing. */
		strokes?: boolean;
	} = $props();
	const m = messages();

	/** A whole number with its unit; "--" when unknown. */
	const whole = (value: number | null, unit: string) =>
		value === null ? '--' : `${Math.round(value)} ${unit}`;
	/** The numbers to show. */
	const items = $derived(
		[
			{ label: m.recorded, value: formatClock(range.stats.seconds) },
			watts && { label: m.stat_average_power, value: whole(range.stats.avgPower, 'W') },
			watts && { label: m.stat_normalized_power, value: whole(range.normalizedPower, 'W') },
			watts && { label: m.max_power, value: whole(range.stats.maxPower, 'W') },
			range.stats.avgTarget !== null && {
				label: m.stat_target,
				value: whole(range.stats.avgTarget, 'W')
			},
			{ label: m.stat_heart_rate, value: whole(range.stats.avgHr, 'bpm') },
			{
				label: strokes ? m.stat_stroke_rate : m.stat_cadence,
				value: whole(range.stats.avgCadence, strokes ? 'spm' : 'rpm')
			}
		].filter((item): item is { label: string; value: string } => !!item)
	);
</script>

<section class="range" aria-labelledby="range-heading" aria-live="polite">
	<h3 id="range-heading">
		{m.selected_range(formatClock(range.from), formatClock(range.to))}
	</h3>
	<dl aria-label={m.selected_span}>
		{#each items as item (item.label)}
			<div>
				<dt>{item.label}</dt>
				<dd>{item.value}</dd>
			</div>
		{/each}
	</dl>
</section>

<style>
	.range {
		margin: 0.75rem 0 1.25rem;
		padding: 0.75rem 1rem;
		border: 1px solid var(--color-border-strong);
		border-radius: 4px;
		background: var(--color-surface-raised);
	}
	h3 {
		margin: 0 0 0.5rem;
		font-size: 1rem;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
		gap: 0.5rem 1rem;
		margin: 0;
	}
	dt {
		font-size: 0.875rem;
		color: var(--color-muted);
	}
	dd {
		margin: 0;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}
</style>
