<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { sportLabel } from '../application/dto';
	import { formatDate, hours } from '$lib/shared-kernel/format';
	import type { MovedEstimate, SportAerobic } from '../application/queries/plan-signals';
	import { messages } from './messages';

	/** Heart rate against usual, decoupling and threshold estimates that moved, per sport. */
	let {
		aerobic,
		moved,
		onestimate
	}: {
		/** Heart rate against usual, for each sport. */
		aerobic: readonly SportAerobic[];
		/** Estimates of the athlete's limits that have changed. */
		moved: readonly MovedEstimate[];
		/** Called when the athlete opens an estimate. */
		onestimate?: (sport: SportId) => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** A difference in heartbeats with its sign, such as "+5 bpm". */
	const signed = (bpm: number) => `${bpm > 0 ? '+' : bpm < 0 ? '−' : '±'}${Math.abs(bpm)} bpm`;
</script>

{#if aerobic.length}
	<dl class="aerobic">
		{#each aerobic as { sport, signals } (sport)}
			{#if signals.offsets.length}
				<div>
					<dt>{m.hr_vs_usual(sportLabel(sport))}</dt>
					<dd class="value">{signed(signals.offsets[0].bpm)}</dd>
					{#if signals.raised}<dd>{m.last3_above}</dd>{/if}
				</div>
			{/if}
			{#if signals.decoupling}
				<div>
					<dt>{m.decoupling(sportLabel(sport))}</dt>
					<dd class="value">{signals.decoupling.percent}%</dd>
					<dd>
						{formatDate(signals.decoupling.at)} · {hours(signals.decoupling.durationMinutes)} · {signals
							.decoupling.underMark
							? m.under5
							: m.over5}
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
		<a href={resolve('/athlete')} onclick={() => onestimate?.(item.sport)}>
			{m.new_estimate(item.text)}
		</a>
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
