<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { elapsed, zoneOfPercent } from './cockpit';
	import type { RunStep } from '../application/use-cases/RunWorkout';

	/**
	 * The workout's power profile as a card: its title, a row of zone-coloured bars with a
	 * marker where the rider is now, and a time axis. Heights follow each step's intensity; a
	 * step without a target leaves a gap rather than a guessed bar. Colours come from the
	 * active scheme's zone tokens; the chart's text alternative is the aria-label summary
	 * (DESIGN.md rule 6). No motion, per DESIGN.md rule 4.
	 */
	let {
		steps,
		index,
		inStep,
		unit = 'watts'
	}: {
		steps: readonly RunStep[];
		/** Current step index. */
		index: number;
		/** Seconds spent in the current step. */
		inStep: number;
		/** Watts for rides, pace for runs. */
		unit?: 'watts' | 'pace';
	} = $props();

	/** The intensity that sets a step's bar height; pace becomes speed so harder is taller. */
	function intensity(target: RunStep['from']): number | null {
		if (target.percent !== null) return target.percent;
		if (target.watts !== null) return target.watts;
		if (target.pace !== null && target.pace > 0) return 1000 / target.pace;
		return target.hr;
	}

	let total = $derived(steps.reduce((sum, step) => sum + step.seconds, 0));
	let top = $derived(
		Math.max(
			0,
			...steps
				.flatMap((step) => [intensity(step.from), intensity(step.to)])
				.filter((v): v is number => v !== null)
		)
	);

	/** Each step as a bar: x position, height from its intensity, and its zone colour. */
	let bars = $derived(
		steps.map((step, i) => {
			const start = steps.slice(0, i).reduce((sum, s) => sum + s.seconds, 0);
			const from = intensity(step.from);
			const to = intensity(step.to);
			const zone =
				step.from.percent !== null && step.to.percent !== null
					? zoneOfPercent((step.from.percent + step.to.percent) / 2, unit)
					: null;
			return {
				index: i,
				left: total ? (start / total) * 100 : 0,
				width: total ? (step.seconds / total) * 100 : 0,
				height: top && from !== null && to !== null ? (Math.max(from, to) / top) * 100 : 0,
				zone,
				done: i < index,
				current: i === index
			};
		})
	);

	/** Where the rider is on the time line, 0–1. */
	let position = $derived.by(() => {
		if (!total) return 0;
		const before = steps.slice(0, index).reduce((sum, s) => sum + s.seconds, 0);
		const here = Math.min(Math.max(0, inStep), steps[index]?.seconds ?? 0);
		return Math.min(1, (before + here) / total);
	});

	/** Time-axis labels at whole minutes, at most five. */
	let ticks = $derived.by(() => {
		if (!(total > 0)) return [];
		const minutes = total / 60;
		const every = [1, 2, 5, 10, 15, 20, 30, 60].find((s) => minutes / s <= 4) ?? 60;
		const result: { at: number; label: string }[] = [];
		for (let m = 0; m * 60 < total; m += every)
			result.push({ at: (m * 60) / total, label: `${m}:00` });
		result.push({
			at: 1,
			label: `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
		});
		return result;
	});

	/** The chart's text alternative: its shape and where the rider is in it. */
	let summary = $derived(
		total
			? `Workout profile: ${steps.length} steps over ${elapsed(total)}. Now in step ${index + 1}.`
			: 'Workout profile.'
	);
</script>

<div class="power-profile">
	<p class="profile-title">Power profile</p>
	<div class="chart" role="img" aria-label={summary}>
		{#each bars as bar (bar.index)}
			<div
				class="bar"
				class:done={bar.done}
				class:current={bar.current}
				class:empty={bar.height === 0}
				style:left="{bar.left}%"
				style:width="{bar.width}%"
				style:height="{bar.height}%"
				style:--zone="var(--color-zone-{bar.zone ?? 1})"
			></div>
		{/each}
		<div class="position-marker" style:left="{position * 100}%"></div>
	</div>
	{#if ticks.length > 0}
		<div class="time-axis" aria-hidden="true">
			{#each ticks as tick (tick.at)}
				<span style:left="{tick.at * 100}%">{tick.label}</span>
			{/each}
		</div>
	{/if}
</div>

<style>
	.power-profile {
		width: 100%;
		background: var(--color-surface-sunken);
		border-radius: 1rem;
		padding: 0.75rem 1rem 0.5rem;
	}
	.profile-title {
		margin: 0 0 0.5rem;
		font-size: 1.125rem;
		font-weight: 700;
		letter-spacing: -0.01em;
		color: var(--color-text-strong);
	}
	.chart {
		position: relative;
		height: 5rem;
	}
	.bar {
		position: absolute;
		bottom: 0;
		border-radius: 2px 2px 0 0;
		background: var(--zone);
	}
	.bar.done {
		opacity: 0.35;
	}
	.bar.current {
		outline: 2px solid var(--color-text);
		outline-offset: 2px;
	}
	.bar.empty {
		background: var(--color-border);
		height: 4px !important;
	}
	.position-marker {
		position: absolute;
		top: -0.25rem;
		bottom: 0;
		width: 0;
		border-left: 2px solid var(--action);
	}
	.position-marker::before {
		content: '';
		position: absolute;
		top: -0.25rem;
		left: -0.3125rem;
		width: 0.625rem;
		height: 0.625rem;
		background: var(--action);
		border-radius: 50%;
	}
	/* Whole-minute labels, edge-aligned so the first and last never clip. */
	.time-axis {
		position: relative;
		height: 1.5rem;
		margin-top: 0.25rem;
		font-size: 1rem;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	.time-axis span {
		position: absolute;
		transform: translateX(-50%);
		white-space: nowrap;
	}
	.time-axis span:first-child {
		transform: translateX(0);
	}
	.time-axis span:last-child {
		transform: translateX(-100%);
	}
</style>
