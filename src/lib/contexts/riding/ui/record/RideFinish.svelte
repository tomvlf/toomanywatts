<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The screen after a ride: how it went, and save or throw away.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatNumber } from '$lib/shared-kernel/format';
	import { formatClock, formatMetres, formatPace } from '$lib/shared-kernel/units';
	import type { RunStep } from '../../application/use-cases/RunWorkout';
	import type { RideSession } from '../ride-session.svelte';
	import { elapsed, zoneOfPercent } from '../cockpit';
	import { messages } from '../messages';
	import { stepLength } from '../workout';
	import { workoutDisc, type RiddenRecord } from './ride-pieces';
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
		ridden,
		pace,
		rowing = false,
		ondiscard
	}: {
		/** The finished ride. */
		session: RideSession;
		/** The ridden line and its record, from the riding screen. */
		ridden: RiddenRecord | null;
		/** Running: pace figures instead of watts. */
		pace: boolean;
		/** Rowing: a split beside the watts, and no climbing. */
		rowing?: boolean;
		/** Discard the unsaved ride, after the rider confirmed. */
		ondiscard: () => void;
	} = $props();

	/** The active language's words; the layout re-mounts this screen on a switch. */
	const m = messages();
	/** What the ride came to; null while riding. */
	let review = $derived(session.review);
	/** The record at rest. */
	let disc = $derived(
		review?.steps && review.durations
			? workoutDisc(review.steps, review.durations, session.ftp, null)
			: (ridden?.disc ?? null)
	);
	/** The line of what was ridden. */
	let trace = $derived(ridden?.trace ?? []);
	/** What kind of ride it was. */
	let kind = $derived(ridden?.kind ?? (review?.workout ? 'workout' : 'free'));
	/** The FTP, or the threshold speed when running; null when unknown. */
	let threshold = $derived(
		pace
			? session.thresholds?.paceSeconds
				? 1000 / session.thresholds.paceSeconds
				: null
			: session.ftp
	);

	/** The average power and speed, whichever was measured: "240 W average, 13.0 km/h". */
	let averages = $derived.by(() => {
		const f = review?.figures;
		if (!f) return '';
		const speed = f.distanceM && f.seconds ? f.distanceM / f.seconds : null;
		const fast =
			speed === null
				? null
				: rowing
					? `${formatClock(500 / speed)} ${m.figure_split}`
					: pace
						? formatPace(1000 / speed)
						: `${formatNumber(speed * 3.6, 1, true)} km/h`;
		const power = f.averagePower === null || pace ? null : `${Math.round(f.averagePower)} W`;
		if (power) return fast ? `${m.average(power)}, ${fast}` : m.average(power);
		return fast ? m.average(fast) : '';
	});

	/** One line: the on-target count, or the averages when no interval had a watt target. */
	let line = $derived(
		review?.workout?.onTarget
			? m.on_target(review.workout.onTarget.count, review.workout.onTarget.total)
			: averages
	);

	/** The three numbers: what was trained for a workout or a free ride, the road covered else. */
	let figures = $derived.by(() => {
		const f = review?.figures;
		if (!f) return [];
		const time = { label: m.figure_time, value: elapsed(f.seconds) };
		if (kind === 'free' && f.normalizedPower === null) {
			return [
				time,
				{
					label: m.figure_distance,
					value: f.distanceM === null ? '--' : formatMetres(f.distanceM)
				},
				{ label: m.figure_load, value: f.load === null ? '--' : String(Math.round(f.load)) }
			];
		}
		if (kind === 'workout' || kind === 'free') {
			return [
				time,
				{
					label: m.figure_normalized_power,
					value: f.normalizedPower === null ? '--' : `${Math.round(f.normalizedPower)} W`
				},
				{ label: m.figure_load, value: f.load === null ? '--' : String(Math.round(f.load)) }
			];
		}
		return [
			{ label: m.figure_distance, value: f.distanceM === null ? '--' : formatMetres(f.distanceM) },
			time,
			rowing
				? { label: m.figure_load, value: f.load === null ? '--' : String(Math.round(f.load)) }
				: { label: m.figure_climbed, value: f.climbedM === null ? '--' : formatMetres(f.climbedM) }
		];
	});

	/** The mean watts a step prescribes, from its watts or from its share of FTP. */
	function askedWatts(from: RunStep['from'], to: RunStep['to']): number | null {
		/** The goal in watts, worked out from a percentage of FTP when needed. */
		const watts = (target: RunStep['from']) =>
			target.watts ??
			(target.percent !== null && session.ftp && !pace
				? (target.percent * session.ftp) / 100
				: null);
		const [a, b] = [watts(from), watts(to)];
		return a === null || b === null ? null : (a + b) / 2;
	}

	/** One interval row: its color, prescription, average and how it came to. */
	let rows = $derived.by(() => {
		const workout = review?.workout;
		const steps = review?.steps;
		if (!workout || !steps) return [];
		return workout.rows.map((row) => {
			const step = steps[row.step];
			// A skipped interval has no ridden target; it still shows what was asked.
			const asked = row.target ?? (step ? askedWatts(step.from, step.to) : null);
			const zone =
				asked !== null && session.ftp ? zoneOfPercent((asked / session.ftp) * 100) : null;
			const judgement =
				row.seconds === 0
					? m.skipped
					: row.cutShort
						? m.unfinished
						: row.onTarget === true
							? m.on_target_word
							: row.onTarget === false && row.gap !== null
								? `${row.gap < 0 ? '−' : '+'}${Math.abs(row.gap)} W`
								: '--';
			return {
				color: `var(--night-zone-${zone || 'none'})`,
				prescription: m.prescription(
					asked === null ? m.interval_n(row.interval) : `${Math.round(asked)} W`,
					stepLength(step?.seconds ?? row.seconds)
				),
				average: row.average === null ? '--' : `${Math.round(row.average)} W`,
				judgement,
				good: row.onTarget === true && !row.cutShort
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
	/** The words on the save button. */
	let saveLabel = $derived(session.error && session.stopped ? m.retry_save : m.save_ride);
</script>

{#if review}
	<div class="record">
		<div class="fin">
			<div class="f-art">
				{#if disc}
					<RecordDisc
						{disc}
						flush
						road={kind === 'course'}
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
			<div class="f-body" role="region" aria-label={m.your_ride} tabindex="0">
				<h1>
					{review.name ||
						(kind === 'outside'
							? m.outside
							: rowing
								? m.free_row
								: pace
									? m.free_run
									: m.free_ride)}
				</h1>
				{#if line}<p class="f-line">{line}</p>{/if}
				<dl class="f-big">
					{#each figures as figure (figure.label)}
						{const [value, unit] = $derived(split(figure.value))}
						<div>
							<dt>{figure.label}</dt>
							<dd>
								{value}{#if unit}<small>{unit}</small>{/if}
							</dd>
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
								<em>
									{#if row.good}<Icon name="check" size={20} />{/if}{row.judgement}
								</em>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			<div class="f-act">
				{#if session.error}<p class="f-error" role="alert">{phrase(session.error)}</p>{/if}
				{#if asked}
					<p class="f-ask">{m.discard_ride_question}</p>
					<button type="button" class="go" onclick={() => (asked = false)}>{m.keep}</button>
					<button type="button" class="quiet bad" onclick={ondiscard}>{m.discard}</button>
				{:else}
					<button
						type="button"
						class="go"
						disabled={session.busy}
						onclick={() => void session.save()}
					>
						{saveLabel}
					</button>
					<button type="button" class="quiet" onclick={() => (asked = true)}>{m.discard}</button>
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
		text-wrap: balance;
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
		grid-template-columns: minmax(0, 2fr) minmax(min-content, 1fr);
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
	/* A narrow phone: long words need the room that the wide margins take. */
	@container record (max-width: 430px) {
		.f-big {
			column-gap: 1rem;
		}
		.f-big dt {
			font-size: 0.875rem;
		}
		.f-list li {
			grid-template-columns: 0.75rem minmax(0, 1fr) auto auto;
			gap: 0.5rem;
			font-size: 1rem;
		}
		.f-act {
			gap: 0.5rem;
		}
		.f-act button {
			padding: 0 0.9rem;
			font-size: 1.0625rem;
		}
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
