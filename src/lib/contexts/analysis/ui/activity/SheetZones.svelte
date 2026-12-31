<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatClock } from '$lib/shared-kernel/units';
	import type { ZoneBar } from './sheet-numbers';
	import { messages } from '../messages';

	/** Time in zones: name, range and time in text; the bar and its hue repeat them. */
	let { zones }: { zones: readonly ZoneBar[] } = $props();
	const m = messages();
</script>

<section aria-label={m.time_in_zones}>
	<h2>{m.time_in_zones}</h2>
	<ul>
		{#each zones as zone (zone.id)}
			<li>
				<span>{zone.name}</span>
				<span class="range">{zone.range}</span>
				<i>
					<b
						style:width={`${Math.max(zone.seconds ? 1 : 0, zone.share * 100)}%`}
						style:background={`var(--color-zone-${zone.hue})`}
					></b>
				</i>
				<span class="time">{formatClock(zone.seconds)}</span>
			</li>
		{/each}
	</ul>
</section>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: 5.6rem 5.4rem minmax(0, 1fr) 3.6rem;
		align-items: center;
		gap: 0.5rem;
		min-height: 32px;
		font-size: 15px;
	}
	.range {
		color: var(--color-muted);
		font-size: 14px;
	}
	i {
		display: block;
		height: 12px;
	}
	b {
		display: block;
		height: 100%;
		border-radius: 0 4px 4px 0;
	}
	.time {
		text-align: right;
	}
</style>
