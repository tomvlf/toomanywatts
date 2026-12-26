<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatClock } from '$lib/shared-kernel/units';
	import type { RangeSummary } from '../../application/queries/activity-streams';

	/** The span selected on the timeline, summarized from its samples in the worker. */
	let { range, watts }: { range: RangeSummary; watts: boolean } = $props();

	/** A whole number with its unit; "--" when unknown. */
	const whole = (value: number | null, unit: string) =>
		value === null ? '--' : `${Math.round(value)} ${unit}`;
	/** The numbers to show. */
	const items = $derived(
		[
			{ label: 'Recorded', value: formatClock(range.stats.seconds) },
			watts && { label: 'Average power', value: whole(range.stats.avgPower, 'W') },
			watts && { label: 'Normalized power', value: whole(range.normalizedPower, 'W') },
			watts && { label: 'Max power', value: whole(range.stats.maxPower, 'W') },
			range.stats.avgTarget !== null && {
				label: 'Target',
				value: whole(range.stats.avgTarget, 'W')
			},
			{ label: 'Heart rate', value: whole(range.stats.avgHr, 'bpm') },
			{ label: 'Cadence', value: whole(range.stats.avgCadence, 'rpm') }
		].filter((item): item is { label: string; value: string } => !!item)
	);
</script>

<section class="range" aria-labelledby="range-heading" aria-live="polite">
	<h3 id="range-heading">
		Selected {formatClock(range.from)}–{formatClock(range.to)}
	</h3>
	<dl aria-label="Selected span">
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
