<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import '@fontsource-variable/gabarito';
	import { formatMetres, reading } from '$lib/shared-kernel/units';
	import type { RideSession } from '../ride-session.svelte';
	import { elapsed, zoneOfPercent } from '../cockpit';
	import { stepLength } from '../workout';
	import { workoutDisc } from './ride-pieces';
	import RecordDisc from './RecordDisc.svelte';

	/**
	 * The finish screen: the record at rest with the ridden line engraved, the ride's name, one
	 * line — "6 of 7 on target", or the average power without watt targets —, three numbers, and
	 * the intervals as a list that alone scrolls. Save ride and Discard stay in view; a failed
	 * save stays with its reason and the button becomes "Retry save".
	 */
	let {
		session,
		trace,
		pace,
		ondiscard
	}: {
		session: RideSession;
		/** The ridden line, one point per recorded second, from the riding screen. */
		trace: readonly { x: number; value: number | null }[];
		/** Running: pace figures instead of watts. */
		pace: boolean;
		/** Discard the unsaved ride, after the rider confirmed. */
		ondiscard: () => void;
	} = $props();

	let review = $derived(session.review);
	let disc = $derived(
		review?.steps && review.durations
			? workoutDisc(review.steps, review.durations, session.ftp, null)
			: null
	);
	let threshold = $derived(
		pace
			? session.thresholds?.paceSeconds
				? 1000 / session.thresholds.paceSeconds
				: null
			: session.ftp
	);

	/** One line: the on-target count, or the average power when no interval had a watt target. */
	let line = $derived(
		review?.workout?.onTarget
			? `${review.workout.onTarget.count} of ${review.workout.onTarget.total} on target`
			: review?.figures.averagePower !== null && review?.figures.averagePower !== undefined
				? `${Math.round(review.figures.averagePower)} W average`
				: ''
	);

	/** The three numbers: time, normalized power and load for a workout; distance, time, climbed else. */
	let figures = $derived.by(() => {
		const f = review?.figures;
		if (!f) return [];
		const time = { label: 'Time', value: elapsed(f.seconds) };
		if (review?.workout) {
			return [
				time,
				{
					label: 'Normalized power',
					value: reading(f.normalizedPower === null ? null : Math.round(f.normalizedPower), 'W')
				},
				{ label: 'Load', value: f.load === null ? '--' : String(Math.round(f.load)) }
			];
		}
		return [
			{ label: 'Distance', value: f.distanceM === null ? '--' : formatMetres(f.distanceM) },
			time,
			{ label: 'Climbed', value: f.climbedM === null ? '--' : formatMetres(f.climbedM) }
		];
	});

	/** One interval row: its color, prescription, average and how it came to. */
	let rows = $derived.by(() => {
		const workout = review?.workout;
		const steps = review?.steps;
		if (!workout || !steps) return [];
		return workout.rows.map((row) => {
			const step = steps[row.step];
			const zone =
				row.target !== null && session.ftp ? zoneOfPercent((row.target / session.ftp) * 100) : null;
			const judgement =
				row.onTarget === true
					? '✓ On target'
					: row.onTarget === false && row.gap !== null
						? `${row.gap < 0 ? '−' : '+'}${Math.abs(row.gap)} W`
						: row.seconds === 0
							? 'Skipped'
							: row.cutShort
								? 'Unfinished'
								: '--';
			return {
					key: `${row.step}-${row.interval}`,
					color: `var(--color-record-zone-${zone ?? 0})`,
					prescription: `${row.target === null ? '--' : `${Math.round(row.target)} W`} for ${stepLength(step?.seconds ?? row.seconds)}`,
					average: row.average === null ? '--' : `${Math.round(row.average)} W`,
					judgement,
					good: row.onTarget === true,
					bad: row.onTarget === false
				};
		});
	});

	/** Discard asks first; the ride is unsaved until the save commits. */
	let asked = $state(false);
	let saveLabel = $derived(session.error && session.stopped ? 'Retry save' : 'Save ride');
</script>

{#if review}
	<div class="record fin">
		<div class="fin-art">
			{#if disc}
				<RecordDisc
					{disc}
					ring={false}
					reading={null}
					label={{ value: '', sub: '' }}
					history={trace}
					count={trace.length}
					{threshold}
				/>
			{/if}
		</div>
		<div class="fin-head">
			<h1>{review.name || 'Ride'}</h1>
			{#if line}<p class="fin-line">{line}</p>{/if}
		</div>
		<dl class="fin-big">
			{#each figures as figure (figure.label)}
				<div>
					<dt>{figure.label}</dt>
					<dd>{figure.value}</dd>
				</div>
			{/each}
		</dl>
		{#if rows.length}
			<ul class="fin-list">
				{#each rows as row (row.key)}
					<li>
						<span class="bar" style:background={row.color}></span>
						<span class="what">{row.prescription}</span>
						<span class="avg">{row.average}</span>
						<span class="judge" class:good={row.good} class:bad={row.bad}>{row.judgement}</span>
					</li>
				{/each}
			</ul>
		{:else}
			<div class="fin-list"></div>
		{/if}
		{#if session.error}<p class="fin-error" role="alert">{session.error}</p>{/if}
		<div class="fin-act">
			{#if asked}
				<p class="fin-ask">Discard this ride?</p>
				<button type="button" class="go" onclick={() => (asked = false)}>Keep</button>
				<button type="button" class="quiet" onclick={ondiscard}>Discard</button>
			{:else}
				<button type="button" class="go" disabled={session.busy} onclick={() => void session.save()}>
					{saveLabel}
				</button>
				<button type="button" class="quiet" onclick={() => (asked = true)}>Discard</button>
			{/if}
		</div>
	</div>
{/if}

<style>
	.record {
		container: record / size;
		height: 100%;
		display: grid;
		grid-template-rows: minmax(0, 30%) auto auto minmax(0, 1fr) auto auto;
		gap: 0.75rem;
		padding: 0.5rem 1.375rem calc(1.125rem + env(safe-area-inset-bottom));
		background: var(--color-record-bg);
		color: var(--color-record-ink);
		font-family: 'Gabarito Variable', system-ui, sans-serif;
		font-variant-numeric: tabular-nums;
		--color-text: var(--color-record-ink);
		--color-text-strong: var(--color-record-ink);
		--color-muted: var(--color-record-muted);
		--color-surface: var(--color-record-panel);
		--color-border: var(--color-record-soft);
		--action: var(--color-record-ink);
		--color-on-action: var(--color-record-bg);
		--color-focus: var(--color-record-mark);
	}
	.fin-art {
		position: relative;
		min-height: 0;
	}
	.fin-head h1 {
		margin: 0;
		font-size: clamp(2rem, 5cqw, 3.25rem);
		line-height: 1.05;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.fin-line {
		margin: 0.375rem 0 0;
		font-size: 1.1875rem;
		color: var(--color-record-muted);
	}
	.fin-big {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.75rem;
		margin: 0;
	}
	.fin-big dt {
		font-size: 0.9375rem;
		color: var(--color-record-muted);
	}
	.fin-big dd {
		margin: 0;
		font-size: clamp(2.125rem, 4.6cqw, 3.5rem);
		line-height: 1;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.fin-list {
		list-style: none;
		margin: 0;
		padding: 0;
		min-height: 0;
		overflow-y: auto;
		display: grid;
		align-content: start;
		gap: 0.5rem;
	}
	.fin-list li {
		display: grid;
		grid-template-columns: 0.75rem 1fr auto minmax(5.75rem, auto);
		align-items: center;
		gap: 0.75rem;
		min-height: 3rem;
		font-size: 1rem;
	}
	.fin-list .bar {
		width: 0.75rem;
		height: 2rem;
		border-radius: 0.375rem;
	}
	.fin-list .avg {
		font-weight: 650;
	}
	.fin-list .judge {
		text-align: right;
		color: var(--color-record-muted);
	}
	.fin-list .judge.good {
		color: var(--color-record-yes);
	}
	.fin-list .judge.bad {
		color: var(--color-record-bad);
	}
	.fin-error {
		margin: 0;
		color: var(--color-record-bad);
		font-size: 1rem;
	}
	.fin-act {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: 0.75rem;
		align-items: center;
	}
	.fin-ask {
		grid-column: 1 / -1;
		margin: 0;
		font-size: 1.125rem;
	}
	.go {
		min-height: 4.75rem;
		border: 0;
		border-radius: 1rem;
		background: var(--color-record-ink);
		color: var(--color-record-bg);
		font-size: 1.5rem;
		font-weight: 700;
		font-family: inherit;
		cursor: pointer;
	}
	.go:disabled {
		background: var(--color-record-soft);
		color: var(--color-record-muted);
		cursor: default;
	}
	.quiet {
		min-height: 3.75rem;
		border: 0;
		border-radius: 1rem;
		background: var(--color-record-key);
		color: var(--color-record-ink);
		font-size: 1.125rem;
		font-weight: 600;
		font-family: inherit;
		cursor: pointer;
	}
	.go:focus-visible,
	.quiet:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
	@container record (min-width: 900px) {
		.record {
			grid-template: auto auto minmax(0, 1fr) auto / minmax(0, 30%) minmax(0, 1fr) auto;
			gap: 1.5rem 2.5rem;
			padding: 2rem 3rem;
			align-items: start;
		}
		.fin-art {
			grid-row: 1 / -1;
			align-self: stretch;
		}
		.fin-head,
		.fin-big,
		.fin-list,
		.fin-error {
			grid-column: 2;
		}
		.fin-act {
			grid-column: 3;
			grid-row: 1 / -1;
			grid-template-columns: 1fr;
			align-content: end;
			align-self: stretch;
		}
	}
</style>
