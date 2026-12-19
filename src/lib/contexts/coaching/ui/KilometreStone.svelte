<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * A roadside kilometre stone, after the markers on mountain passes: days to the goal on its
	 * face, this week's place and ramp below. Decorative framing for numbers the page also states
	 * in text, so the whole stone reads as one image with a full label.
	 */
	let {
		days,
		week,
		weeks,
		ramp,
		cap
	}: {
		/** Whole days to the goal; negative once it has passed. */
		days: number;
		/** 1-based week holding today, or null outside the plan. */
		week: number | null;
		weeks: number;
		/** This week's ramp as text, such as "+4.8%", or null when unknown or easier. */
		ramp: string | null;
		/** A short word on the cap, such as the goal priority. */
		cap: string;
	} = $props();

	const face = $derived(days >= 0 ? String(days) : '--');
	const unit = $derived(days === 1 ? 'day' : 'days');
	const label = $derived(
		[
			days >= 0 ? `${days} ${unit} to the goal` : 'Goal passed',
			week !== null ? `week ${week} of ${weeks}` : null,
			ramp ? `this week ${ramp}` : null
		]
			.filter(Boolean)
			.join(', ')
	);
</script>

<svg class="stone" viewBox="0 0 96 124" role="img" aria-label={label}>
	<path class="body" d="M8 120V42a40 40 0 0 1 80 0v78z" />
	<path class="cap" d="M8 42a40 40 0 0 1 80 0z" />
	<text x="48" y="32" class="cap-text">{cap}</text>
	<text x="48" y="70" class="big">{face}</text>
	<text x="48" y="83" class="small">{days >= 0 ? unit : 'passed'}</text>
	<line x1="20" x2="76" y1="91" y2="91" />
	<text x="48" y="104" class="small strong">
		{week !== null ? `wk ${week}/${weeks}` : `${weeks} wk`}
	</text>
	{#if ramp}<text x="48" y="116" class="small strong">{ramp}</text>{/if}
</svg>

<style>
	.stone {
		width: 5.5rem;
		height: auto;
		flex: none;
	}
	.body {
		fill: var(--color-surface);
		stroke: var(--color-text-strong);
		stroke-width: 2;
	}
	.cap {
		fill: var(--color-brand-accent);
		stroke: var(--color-text-strong);
		stroke-width: 2;
	}
	line {
		stroke: var(--color-text-strong);
	}
	text {
		text-anchor: middle;
		fill: var(--color-text-strong);
		font-variant-numeric: tabular-nums;
	}
	.cap-text {
		font-size: 13px;
		font-weight: 800;
		fill: var(--color-brand-on-accent);
	}
	.big {
		font-size: 26px;
		font-weight: 800;
	}
	.small {
		font-size: 11px;
	}
	.strong {
		font-weight: 700;
	}
</style>
