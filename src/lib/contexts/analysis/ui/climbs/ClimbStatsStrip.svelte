<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatNumber } from '$lib/shared-kernel/format';
	import type { ClimbDetailDto } from '../../application/dto';
	import { categoryColor, clock, km, metres, percent } from './palette';
	import { messages } from '../messages';

	/** The strip's words. */
	const m = messages();

	/**
	 * Exact climb summary strip for the detail page. It carries distance, gain, average
	 * grade, FIETS, category, repeat count and best time; missing fixed windows remain
	 * in the separate steepest table rather than being fabricated here.
	 */
	let { detail }: { detail: ClimbDetailDto } = $props();
</script>

<dl class="training-stats" aria-label={m.climb_summary}>
	<div>
		<dt>{m.stat_distance}</dt>
		<dd>{km(detail.climb.lengthM)}</dd>
	</div>
	<div>
		<dt>{m.stat_gain}</dt>
		<dd>{metres(detail.climb.gain)}</dd>
	</div>
	<div>
		<dt>{m.stat_average_grade}</dt>
		<dd>{percent(detail.climb.avgGrade)}</dd>
	</div>
	<div>
		<dt>FIETS</dt>
		<dd>{formatNumber(detail.climb.fiets, 1, true)}</dd>
	</div>
	<div>
		<dt>{m.stat_category}</dt>
		<dd>
			{#if detail.climb.category}
				<span class="badge" style="background: {categoryColor(detail.climb.category)}">
					{detail.climb.category}
				</span>
			{:else}
				<span class="badge none">{m.stat_uncategorized}</span>
			{/if}
		</dd>
	</div>
	<div>
		<dt>{m.stat_times_climbed}</dt>
		<dd>{detail.timesClimbed}</dd>
	</div>
	<div>
		<dt>{m.stat_best_time}</dt>
		<dd>{clock(detail.bestTimeMs)}</dd>
	</div>
</dl>

<style>
	.badge {
		display: inline-block;
		color: var(--color-on-action);
		padding: 0.2rem 0.45rem;
		border-radius: 0.4rem;
	}
	.badge.none {
		background: var(--color-neutral-fill);
	}
</style>
