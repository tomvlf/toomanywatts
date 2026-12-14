<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ClimbDetailDto } from '../../application/dto';
	import { categoryColor, km, metres, percent } from './palette';

	/**
	 * Exact climb summary strip for the detail page. It carries distance, gain, average
	 * grade, FIETS, category, repeat count and best time; missing fixed windows remain
	 * in the separate steepest table rather than being fabricated here.
	 */
	let { detail }: { detail: ClimbDetailDto } = $props();

	const clock = (ms: number | null) => {
		if (ms == null) return '--';
		const seconds = Math.round(ms / 1000);
		return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min`;
	};
</script>

<dl class="training-stats" aria-label="Climb summary">
	<div>
		<dt>Distance</dt>
		<dd>{km(detail.climb.lengthM)}</dd>
	</div>
	<div>
		<dt>Gain</dt>
		<dd>{metres(detail.climb.gain)}</dd>
	</div>
	<div>
		<dt>Average grade</dt>
		<dd>{percent(detail.climb.avgGrade)}</dd>
	</div>
	<div>
		<dt>FIETS</dt>
		<dd>{detail.climb.fiets.toFixed(1)}</dd>
	</div>
	<div>
		<dt>Category</dt>
		<dd>
			{#if detail.climb.category}
				<span class="badge" style="background: {categoryColor(detail.climb.category)}">
					{detail.climb.category}
				</span>
			{:else}
				<span class="badge none">Uncategorized</span>
			{/if}
		</dd>
	</div>
	<div>
		<dt>Times climbed</dt>
		<dd>{detail.timesClimbed}</dd>
	</div>
	<div>
		<dt>Best time</dt>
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
