<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import '@fontsource-variable/gabarito';
	import { formatMetres } from '$lib/shared-kernel/units';
	import type { RideSession } from '../ride-session.svelte';
	import { elapsed, zoneOfPercent } from '../cockpit';
	import { stepLength } from '../workout';
	import { workoutDisc } from './ride-pieces';
	import Icon from './Icon.svelte';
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
					value: f.normalizedPower === null ? '--' : `${Math.round(f.normalizedPower)} W`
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
			// A skipped interval has no ridden target; it still shows what was asked.
			const asked =
				row.target ??
				(step?.from.watts != null && step.to.watts !== null
					? (step.from.watts + step.to.watts) / 2
					: null);
			const zone = asked !== null && session.ftp ? zoneOfPercent((asked / session.ftp) * 100) : null;
			const judgement =
				row.onTarget === true
					? 'On target'
					: row.onTarget === false && row.gap !== null
						? `${row.gap < 0 ? '−' : '+'}${Math.abs(row.gap)} W`
						: row.seconds === 0
							? 'Skipped'
							: row.cutShort
								? 'Unfinished'
								: '--';
			return {
					color: `var(--color-record-zone-${zone ?? 0})`,
					prescription: `${asked === null ? `Interval ${row.interval}` : `${Math.round(asked)} W`} for ${stepLength(step?.seconds ?? row.seconds)}`,
					average: row.average === null ? '--' : `${Math.round(row.average)} W`,
					judgement,
					good: row.onTarget === true
				};
		});
	});

	/** "8.4 km" as the prototype sets it: the number large, the unit small beside it. */
	function split(value: string): [string, string] {
		const at = value.lastIndexOf(' ');
		return at < 0 ? [value, ''] : [value.slice(0, at), value.slice(at + 1)];
	}

	/** Discard asks first; the ride is unsaved until the save commits. */
	let asked = $state(false);
	let saveLabel = $derived(session.error && session.stopped ? 'Retry save' : 'Save ride');
</script>

{#if review}
	<div class="record">
		<div class="fin">
			<div class="f-art">
				{#if disc}
					<RecordDisc
						{disc}
						flush
						ring={false}
						reading={null}
						label={{ value: '', sub: '' }}
						history={trace}
						count={trace.length}
						{threshold}
					/>
				{/if}
			</div>
			<!-- A scrolling region needs to be reachable by keyboard. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="f-body" role="region" aria-label="Your ride" tabindex="0">
				<h1>{review.name || 'Ride'}</h1>
				{#if line}<p class="f-line">{line}</p>{/if}
				<dl class="f-big">
					{#each figures as figure (figure.label)}
						{@const [value, unit] = split(figure.value)}
						<div>
							<dt>{figure.label}</dt>
							<dd>{value}{#if unit}<small>{unit}</small>{/if}</dd>
						</div>
					{/each}
				</dl>
				{#if rows.length}
					<ul class="f-list">
						<!-- By place: an interval ridden twice after Back has two rows. -->
						{#each rows as row, i (i)}
							<li>
								<i style:background={row.color}></i>
								<span>{row.prescription}</span>
								<b>{row.average}</b>
								<em>{#if row.good}<Icon name="check" size={20} />{/if}{row.judgement}</em>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			<div class="f-act">
				{#if session.error}<p class="f-error" role="alert">{session.error}</p>{/if}
				{#if asked}
					<p class="f-ask">Discard this ride?</p>
					<button type="button" class="go" onclick={() => (asked = false)}>Keep</button>
					<button type="button" class="quiet bad" onclick={ondiscard}>Discard</button>
				{:else}
					<button
						type="button"
						class="go"
						disabled={session.busy}
						onclick={() => void session.save()}
					>
						{saveLabel}
					</button>
					<button type="button" class="quiet" onclick={() => (asked = true)}>Discard</button>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	/* The prototype's finish screen (docs/prototypes/ride/base.css), px / 16. */
	.record {
		container: record / size;
		overflow: hidden;
		background: var(--color-record-panel);
		color: var(--color-record-ink);
		font-family: 'Gabarito Variable', system-ui, sans-serif;
		font-variant-numeric: tabular-nums;
		line-height: 1.5;
		--color-text: var(--color-record-ink);
		--color-text-strong: var(--color-record-ink);
		--color-muted: var(--color-record-muted);
		--color-surface: var(--color-record-panel);
		--color-border: var(--color-record-soft);
		--action: var(--color-record-ink);
		--color-on-action: var(--color-record-bg);
		--color-focus: var(--color-record-mark);
	}
	.fin {
		height: 100%;
		display: grid;
		grid-template: 30% minmax(0, 1fr) auto / minmax(0, 1fr);
	}
	h1,
	p,
	dl,
	dd,
	ul {
		margin: 0;
		padding: 0;
		max-width: none;
	}
	.f-art {
		min-width: 0;
		min-height: 0;
	}
	.f-body {
		overflow-y: auto;
		padding: 1.5rem clamp(1.25rem, 5cqw, 4rem) 0.75rem;
	}
	.f-body:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: -3px;
	}
	h1 {
		font-size: clamp(2rem, 5cqw, 3.25rem);
		line-height: 1.05;
		font-weight: 750;
		letter-spacing: -0.02em;
	}
	.f-line {
		margin-top: 0.375rem;
		font-size: 1.125rem;
		color: var(--color-record-muted);
	}
	.f-big {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem clamp(1.5rem, 5cqw, 4rem);
		margin: 1.375rem 0 1.25rem;
	}
	.f-big div {
		display: flex;
		flex-direction: column-reverse;
	}
	.f-big dt {
		font-size: 1rem;
		color: var(--color-record-muted);
	}
	.f-big dd {
		font-size: clamp(2.125rem, 4.6cqw, 3.5rem);
		line-height: 1.05;
		font-weight: 750;
		letter-spacing: -0.02em;
	}
	.f-big small {
		margin-left: 0.15em;
		font-size: 0.5em;
		font-weight: 600;
		letter-spacing: 0;
	}
	.f-list {
		list-style: none;
	}
	.f-list li {
		min-height: 3rem;
		display: grid;
		grid-template-columns: 0.75rem 1fr auto minmax(5.75rem, auto);
		align-items: center;
		gap: 0.75rem;
		font-size: 1.0625rem;
		border-top: 1px solid var(--color-record-soft);
	}
	.f-list i {
		width: 0.75rem;
		height: 1.5rem;
		border-radius: 0.25rem;
	}
	.f-list b {
		font-weight: 650;
	}
	.f-list em {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: 0.25rem;
		font-style: normal;
		color: var(--color-record-muted);
	}
	.f-act {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: 0.75rem;
		padding: 0.75rem clamp(1.25rem, 5cqw, 4rem) calc(1rem + env(safe-area-inset-bottom));
	}
	.f-error,
	.f-ask {
		grid-column: 1 / -1;
		font-size: 1.125rem;
	}
	.f-error {
		color: var(--color-record-bad);
	}
	button {
		min-height: 3.75rem;
		padding: 0 1.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.625rem;
		border: 0;
		border-radius: 1.875rem;
		font: inherit;
		line-height: 1.1;
		cursor: pointer;
		touch-action: manipulation;
	}
	.go {
		background: var(--color-record-ink);
		color: var(--color-record-bg);
		font-size: 1.25rem;
		font-weight: 700;
	}
	.quiet {
		background: var(--color-record-soft);
		color: var(--color-record-ink);
		font-size: 1.125rem;
		font-weight: 600;
	}
	.quiet.bad {
		color: var(--color-record-bad);
	}
	button:disabled {
		opacity: 0.55;
		cursor: default;
	}
	button:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
	@container record (min-width: 900px) {
		.fin {
			grid-template: minmax(0, 1fr) auto / minmax(0, 1fr) minmax(0, 1fr);
		}
		.f-art {
			grid-row: 1 / 3;
		}
		.f-body {
			padding-top: 3rem;
		}
		.f-act {
			padding-bottom: 2rem;
		}
	}
	@container record (max-height: 480px) {
		.fin {
			grid-template: minmax(0, 1fr) auto / 34% minmax(0, 1fr);
		}
		.f-art {
			grid-row: 1 / 3;
		}
		button {
			min-height: 3.25rem;
		}
	}
</style>
