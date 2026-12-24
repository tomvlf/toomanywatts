<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { sportLabel } from '../application/dto';
	import { hours } from '../application/queries/duration';
	import type { MovedEstimate, SportAerobic } from '../application/queries/plan-signals';

	/** Heart rate against usual, decoupling and threshold estimates that moved, per sport. */
	let {
		aerobic,
		moved,
		onestimate
	}: {
		aerobic: readonly SportAerobic[];
		moved: readonly MovedEstimate[];
		onestimate?: (sport: SportId) => void;
	} = $props();

	const signed = (bpm: number) => `${bpm > 0 ? '+' : bpm < 0 ? '−' : '±'}${Math.abs(bpm)} bpm`;
</script>

{#if aerobic.length}
	<dl class="aerobic">
		{#each aerobic as { sport, signals } (sport)}
			{#if signals.offsets.length}
				<div>
					<dt>{sportLabel(sport)} heart rate vs usual</dt>
					<dd class="value">{signed(signals.offsets[0].bpm)}</dd>
					{#if signals.raised}<dd>Last 3 at least 5 bpm above</dd>{/if}
				</div>
			{/if}
			{#if signals.decoupling}
				<div>
					<dt>{sportLabel(sport)} decoupling</dt>
					<dd class="value">{signals.decoupling.percent}%</dd>
					<dd>
						{new Date(signals.decoupling.at).toISOString().slice(0, 10)} · {hours(
							signals.decoupling.durationMinutes
						)} · {signals.decoupling.underMark ? 'under 5%' : '5% or more'}
					</dd>
				</div>
			{/if}
		{/each}
	</dl>
{:else if !moved.length}
	<p class="muted">--</p>
{/if}
{#each moved as item (item.sport)}
	<p class="estimates">
		<a href={resolve('/athlete')} onclick={() => onestimate?.(item.sport)}>New estimate: {item.text}</a>
	</p>
{/each}

<style>
	.aerobic {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: 0.75rem;
		margin: 0.75rem 0 0;
	}
	.aerobic div {
		padding: 0.75rem 1rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 8px;
	}
	dt {
		font-weight: 650;
		color: var(--color-muted);
	}
	dd {
		margin: 0;
	}
	.value {
		font-size: 1.4rem;
		font-weight: 700;
	}
	.muted {
		color: var(--color-muted);
	}
	.estimates {
		margin: 0.5rem 0 0;
	}
</style>
