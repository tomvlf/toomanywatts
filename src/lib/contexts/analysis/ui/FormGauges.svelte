<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { gaugeArc, gaugePoint, type Gauge } from './form-gauges';

	/**
	 * Fitness, form and fatigue as three open gauges with the value in the middle and the status
	 * in words below. The arcs are decoration: the number and the word carry the meaning, so a
	 * missing value shows `--` and no marker rather than a guessed one.
	 */
	let {
		fitness,
		form,
		fatigue
	}: {
		fitness: Gauge;
		form: Gauge;
		fatigue: Gauge;
	} = $props();

	const gauges = $derived([
		{ name: 'Fitness', abbr: 'CTL', title: 'Chronic training load', gauge: fitness, signed: false },
		{ name: 'Form', abbr: 'TSB', title: 'Training stress balance', gauge: form, signed: true },
		{ name: 'Fatigue', abbr: 'ATL', title: 'Acute training load', gauge: fatigue, signed: false }
	]);

	/** One decimal, as the chart's table; form carries its sign. */
	function shown(value: number | null, signed: boolean) {
		if (value === null) return '--';
		// Round first, so -0.04 reads 0.0, never -0.0.
		const rounded = Math.round(value * 10) / 10 || 0;
		const text = rounded.toFixed(1);
		return signed && rounded > 0 ? `+${text}` : text;
	}
</script>

<dl class="gauges">
	{#each gauges as { name, abbr, title, gauge, signed } (name)}
		{@const marker = gauge.position === null ? null : gaugePoint(gauge.position)}
		<div class="gauge">
			<dt>{name} <abbr {title}>{abbr}</abbr></dt>
			<dd class="dial">
				<svg viewBox="0 0 100 86" aria-hidden="true">
					{#each gauge.bands as band, index (index)}
						<path d={gaugeArc(band.from, band.to)} style:stroke="var(--color-zone-{band.zone})" />
					{/each}
					{#if marker}<circle cx={marker.x} cy={marker.y} r="5.5" />{/if}
				</svg>
				<span class="value">{shown(gauge.value, signed)}</span>
			</dd>
			<dd class="status">{gauge.status ?? 'Not enough data'}</dd>
		</div>
	{/each}
</dl>

<style>
	.gauges {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
		margin: 0;
	}
	/* The name comes first in the markup, so it is read first; on screen it sits under the dial. */
	.gauge {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 0;
		text-align: center;
	}
	.dial {
		position: relative;
		width: min(100%, 9.5rem);
		order: -1;
	}
	svg {
		display: block;
		width: 100%;
		overflow: visible;
	}
	path {
		fill: none;
		stroke-width: 7;
	}
	circle {
		fill: var(--color-surface);
		stroke: var(--color-text);
		stroke-width: 2.5;
	}
	dd {
		margin: 0;
	}
	.value {
		position: absolute;
		inset: 0 0 12%;
		display: grid;
		place-items: center;
		font-size: clamp(1.25rem, 5.5vw, 1.75rem);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	/* Name and abbreviation on one line in a phone's third of the width. */
	dt {
		margin-top: 0.25rem;
		font-size: 0.9rem;
		font-weight: 700;
		letter-spacing: 0.03em;
		text-transform: uppercase;
		white-space: nowrap;
	}
	abbr {
		text-decoration: none;
		color: var(--color-muted);
	}
	.status {
		color: var(--color-muted);
	}
</style>
