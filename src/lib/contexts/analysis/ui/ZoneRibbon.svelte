<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ZoneSet } from '../application/dto';
	import { ribbonSegments } from './zone-ribbon';

	/**
	 * One zone set as a single bar, a quick picture of where the zones sit around threshold.
	 * Decorative only: the table beside it holds the same zones as text, so the bar is
	 * hidden from assistive technology and every swatch also carries its zone label.
	 */
	let { set, pace = false }: { set: ZoneSet; pace?: boolean } = $props();

	const segments = $derived(ribbonSegments(set, pace));
	/** Heart rate and pace 5a-5c take the hues of power levels 5-7. */
	const hue = (index: number) => `var(--color-zone-${Math.min(7, index + 1)})`;
</script>

<div class="ribbon" aria-hidden="true">
	<div class="labels">
		{#each segments as segment (segment.id)}
			<span style:flex-basis="{segment.share}%">Z{segment.id}</span>
		{/each}
	</div>
	<div class="bar">
		{#each segments as segment, index (segment.id)}
			<span style:flex-basis="{segment.share}%" style:background={hue(index)}></span>
		{/each}
	</div>
	<div class="scale">
		<span>{pace ? 'Slower' : 'Easier'}</span>
		<span>{pace ? 'Faster' : 'Harder'}</span>
	</div>
</div>

<style>
	.ribbon {
		max-width: 36rem;
		margin-block: 0.25rem 0.75rem;
	}
	.labels,
	.bar,
	.scale {
		display: flex;
	}
	.labels span {
		text-align: center;
		font-size: 0.875rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		min-width: 0;
	}
	.bar {
		gap: 2px;
		height: 1rem;
	}
	.bar span {
		border: 1px solid var(--color-control-border);
		border-radius: 3px;
		min-width: 0;
	}
	.scale {
		justify-content: space-between;
		font-size: 0.875rem;
		color: var(--color-muted);
	}
	@media (forced-colors: active) {
		.bar span {
			forced-color-adjust: none;
		}
	}
</style>
