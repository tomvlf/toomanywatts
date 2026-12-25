<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The Time machine: you today against you on any day of the last year, in numbers, on a known
	// climb or race, and in how long you hold an effort. Ported from prototype 11 of
	// docs/prototypes/athlete/. Today is always coral and left, the other you teal and right.
	import '@fontsource-variable/rethink-sans';
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { getSport, type Sport, type SportId } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		effortScale,
		figuresOn,
		firstKnownDay,
		hasEffortScale,
		holdTime,
		knownOn,
		placesFor,
		placeSeconds,
		quickDays,
		sideOn,
		type Side,
		type TimeMachine
	} from '../../application/queries/time-machine';
	import SportIcon from '../athlete/SportIcon.svelte';
	import DayPicker from './DayPicker.svelte';
	import HowLongView from './HowLongView.svelte';
	import NumbersView from './NumbersView.svelte';
	import RoadView from './RoadView.svelte';
	import { bandName, effortAt, holdText, rows, thenText, timeText } from './words';

	let {
		result,
		sports,
		sport,
		onSport
	}: {
		/** Null while the read is still running. */
		result: Result<TimeMachine> | null;
		sports: readonly Sport[];
		sport: SportId;
		onSport: (id: SportId) => void;
	} = $props();

	type Tab = 'numbers' | 'road' | 'howLong';
	const EFFORT_STEPS = 200;
	let wanted = $state<Tab>('numbers');
	/** The chosen place per sport; the first one until then. */
	let placeOf = $state<Record<SportId, string>>({});
	/** The middle of the scale: near threshold, where a few watts change the time most. */
	let effortStep = $state(EFFORT_STEPS / 2);
	/** The other day; null until one is chosen. */
	let picked = $state<number | null>(null);
	let start = $state.raw({ race: true });

	const data = $derived(result?.ok ? result.value : null);
	/** Without an earlier day there is nobody to meet. */
	const past = $derived(data && data.from < data.today ? data.sports[sport]! : null);
	const watts = $derived(past?.unit === 'watts');
	const first = $derived(data ? firstKnownDay(data, sport) : null);
	const quick = $derived(data ? quickDays(data) : null);
	/** A sport without any known day still shows the numbers of all sports together. */
	const canPick = (day: number) => first === null || (past !== null && knownOn(past, day));
	const opening = $derived(
		data === null
			? 0
			: quick?.yearAgo != null && canPick(quick.yearAgo)
				? quick.yearAgo
				: (first ?? data.from)
	);
	const day = $derived(data ? Math.min(data.today - 1, Math.max(data.from, picked ?? opening)) : 0);
	const now = $derived(data && past ? sideOn(data, sport, data.today) : null);
	const then = $derived(data && past ? sideOn(data, sport, day) : null);
	const other = $derived(data ? thenText(day, data.today) : '');

	const places = $derived(placesFor(sport));
	const place = $derived(places.find(({ id }) => id === placeOf[sport]) ?? places[0]);
	const tabs = $derived.by((): { id: Tab; name: string }[] => [
		{ id: 'numbers', name: 'Numbers' },
		...(places.length ? [{ id: 'road' as const, name: watts ? 'Climbs' : 'Races' }] : []),
		...(past && hasEffortScale(past) ? [{ id: 'howLong' as const, name: 'How long' }] : [])
	]);
	const tab = $derived(tabs.some(({ id }) => id === wanted) ? wanted : 'numbers');

	/* ---- what the open tab shows ---- */
	const table = $derived(
		tab === 'numbers' && data && now && then
			? rows(figuresOn(data, sport, now), figuresOn(data, sport, then), data.sports[sport]!.unit)
			: []
	);
	const seconds = (side: Side | null) =>
		tab === 'road' && past && side && place ? placeSeconds(past, side, place) : null;
	const nowSeconds = $derived(seconds(now));
	const thenSeconds = $derived(seconds(then));
	const scale = $derived(tab === 'howLong' && past && now ? effortScale(past, now) : null);
	const effort = $derived(
		scale && past ? effortAt(scale, effortStep / EFFORT_STEPS, past.unit) : null
	);
	const holds = (side: Side | null) =>
		holdText(effort && side?.curve ? holdTime(side.curve, effort.output) : null);
	const score = $derived.by((): [string, string] => {
		if (tab === 'road') return [timeText(nowSeconds), timeText(thenSeconds)];
		if (tab === 'howLong') return [holds(now), holds(then)];
		const won = (who: 'now' | 'then') => String(table.filter((row) => row.won === who).length);
		return [won('now'), won('then')];
	});
	const spoken = $derived(
		effort
			? `${effort.text}, ${bandName(effort.band)}. Today ${score[0]}, ${other.toLowerCase()} ${score[1]}`
			: ''
	);
	/** What today lacks for the open tab; it is entered on Athlete. */
	const missing = $derived.by(() => {
		if (!now || tab === 'numbers') return null;
		const threshold = watts ? 'Add your FTP' : 'Add your threshold pace';
		if (tab === 'howLong') return now.threshold === null ? threshold : null;
		if (now.curve === null) return threshold;
		return watts && now.weightKg === null ? 'Add your weight' : null;
	});
	/** Only the weight keeps the other day off the road, so an older one brings it back. */
	const olderWeight = $derived(
		tab === 'road' && watts && !missing && then?.curve != null && then.weightKg === null
	);

	/* ---- choosing ---- */
	function chooseSport(id: SportId) {
		// The day stays, unless the other sport has nothing to show for it.
		if (data && picked !== null && !knownOn(data.sports[id]!, picked))
			picked = firstKnownDay(data, id) ?? picked;
		onSport(id);
		start = { race: true };
	}
	function chooseTab(id: Tab) {
		wanted = id;
		start = { race: true };
	}
	let tablist = $state<HTMLElement>();
	async function tabKey(event: KeyboardEvent) {
		const by: Record<string, number> = {
			ArrowLeft: -1,
			ArrowUp: -1,
			ArrowRight: 1,
			ArrowDown: 1
		};
		const at = tabs.findIndex(({ id }) => id === tab);
		const ends: Record<string, number> = { Home: 0, End: tabs.length - 1 };
		const step = by[event.key];
		const next =
			ends[event.key] ?? (step === undefined ? undefined : (at + step + tabs.length) % tabs.length);
		if (next === undefined) return;
		event.preventDefault();
		chooseTab(tabs[next]!.id);
		await tick();
		tablist?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
	}
	function drag(to: number) {
		picked = to;
		if (start.race) start = { race: false };
	}
	function jump(to: number) {
		picked = to;
		start = { race: true };
	}
	function choosePlace(id: string) {
		placeOf[sport] = id;
		start = { race: true };
	}
	const iconSport = $derived(getSport(sport).ok ? sport : 'ride');
</script>

<div class="time">
	<h1 class="visually-hidden">Time machine</h1>
	{#if result === null}
		<p class="state" role="status">Loading…</p>
	{:else if !result.ok}
		<p class="state" role="alert">{result.error}</p>
	{:else if !data || !past || !quick}
		<div class="empty">
			<p>Ride for a month, then meet yourself here</p>
			<a href={resolve('/activities')}>Activities</a>
		</div>
	{:else}
		<div class="frame">
			<fieldset class="sport">
				<legend class="visually-hidden">Sport</legend>
				{#each sports as option (option.id)}
					<label>
						<input
							type="radio"
							name="time-sport"
							value={option.id}
							checked={sport === option.id}
							onchange={() => chooseSport(option.id)}
							aria-label={option.label}
						/>
						<span><SportIcon sport={option.id} label={option.label} /></span>
					</label>
				{/each}
			</fieldset>
			<div class="what" role="tablist" aria-label="Compare" bind:this={tablist}>
				{#each tabs as { id, name } (id)}
					<button
						type="button"
						role="tab"
						id="time-tab-{id}"
						aria-controls="time-stage"
						aria-selected={id === tab}
						tabindex={id === tab ? 0 : -1}
						onclick={() => chooseTab(id)}
						onkeydown={tabKey}
					>
						<svg viewBox="0 0 44 32" aria-hidden="true">
							{#if id === 'numbers'}
								<path class="now" d="M2 4H27V12H20V20H31V28H2z" />
								<path class="other" d="M27 4H42V28H31V20H20V12H27z" />
							{:else if id === 'howLong'}
								<circle class="dial" cx="22" cy="18" r="11.5" />
								<path class="now" d="M22 18V6.5A11.5 11.5 0 0 1 32 23.8z" />
								<path class="dial" d="M18 2h8M22 2v4" />
							{:else if watts}
								<path class="land" d="M2 28L28 4L42 28z" />
								<path class="road" d="M2 28L28 4" />
								<circle class="now" cx="24" cy="7.5" r="4.5" />
								<circle class="other" cx="13" cy="18" r="4.5" />
							{:else}
								<path class="land" d="M2 22H42V28H2z" />
								<path class="flag" d="M38 22V4M38 4l-12 4 12 4z" />
								<circle class="now" cx="28" cy="20" r="4.5" />
								<circle class="other" cx="13" cy="20" r="4.5" />
							{/if}
						</svg>
						{name}
					</button>
				{/each}
			</div>
			<div class="stage" id="time-stage" role="tabpanel" aria-labelledby="time-tab-{tab}">
				<dl class="score">
					<div>
						<dt>Today</dt>
						<dd>{score[0]}</dd>
					</div>
					<div>
						<dt>{other}</dt>
						<dd>{score[1]}</dd>
					</div>
				</dl>
				<div class="view">
					{#if tab === 'numbers'}
						<NumbersView rows={table} {other} />
					{:else if tab === 'road' && place}
						<RoadView
							sport={iconSport}
							{places}
							{place}
							now={nowSeconds}
							then={thenSeconds}
							{other}
							{start}
							onPlace={choosePlace}
						/>
					{:else}
						<HowLongView
							{scale}
							unit={past.unit}
							{effort}
							step={effortStep}
							last={EFFORT_STEPS}
							{spoken}
							onStep={(step) => (effortStep = step)}
						/>
					{/if}
					{#if missing}<a class="missing" href={resolve('/athlete')}>{missing}</a>{/if}
					{#if olderWeight}
						<a class="missing older" href={resolve('/athlete')}>Add an older weight</a>
					{/if}
				</div>
			</div>
			<div class="pick">
				<DayPicker {data} {day} {quick} {canPick} onDrag={drag} onQuick={jump} />
			</div>
		</div>
	{/if}
</div>

<style>
	.time {
		--pad: 1.25rem;
		container: time / inline-size;
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		margin-inline: 0;
		background: var(--color-bg);
		color: var(--color-text);
		font-family: 'Rethink Sans Variable', system-ui, sans-serif;
		line-height: 1.4;
	}
	.time,
	.time :global(*) {
		box-sizing: border-box;
		min-width: 0;
	}
	.time :global(button) {
		font-family: inherit;
		touch-action: manipulation;
	}
	.frame {
		flex: 1;
		display: grid;
		grid-template:
			'head' auto
			'what' auto
			'stage' minmax(290px, 1fr)
			'when' auto / minmax(0, 1fr);
	}
	.sport {
		grid-area: head;
		justify-self: end;
		display: flex;
		gap: 2px;
		margin: 0.25rem var(--pad);
		padding: 0;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface);
	}
	.sport label {
		position: relative;
		display: flex;
	}
	.sport input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.sport span {
		display: grid;
		place-items: center;
		min-width: 44px;
		height: 44px;
		padding: 0 0.6rem;
		border-radius: 99px;
		font-weight: 600;
	}
	.sport input:checked + span {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.sport input:focus-visible + span {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.what {
		grid-area: what;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: 0.5rem;
		padding: 0.25rem var(--pad) 0.75rem;
	}
	.what button {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 0.2rem;
		min-height: 76px;
		padding: 0;
		border: 0;
		border-radius: 18px;
		background: var(--color-surface);
		color: var(--color-text);
		font-weight: 650;
	}
	.what [aria-selected='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.what svg {
		width: 44px;
		height: 30px;
		fill: none;
		stroke-width: 3;
	}
	.now {
		fill: var(--time-now);
	}
	.other {
		fill: var(--time-other);
	}
	.land {
		fill: var(--time-land);
	}
	.road {
		stroke: var(--time-then-ink);
	}
	.flag {
		fill: var(--time-flag);
		stroke: var(--time-flag);
		stroke-width: 2;
	}
	.dial {
		fill: var(--time-then-ink);
		stroke: var(--time-other);
	}
	.stage {
		grid-area: stage;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}
	.score {
		display: grid;
		grid-template-columns: 1fr 1fr;
		margin: 0;
	}
	.score div {
		padding: 0.6rem var(--pad) 0.5rem;
		background: var(--time-now);
		color: var(--time-now-ink);
	}
	.score div + div {
		background: var(--time-then);
		color: var(--time-then-ink);
		text-align: right;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0;
		font-size: clamp(2rem, 10.5cqw, 2.75rem);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		line-height: 1.05;
		letter-spacing: -0.04em;
		word-spacing: 0.1em;
		white-space: nowrap;
	}
	.view {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
	}
	.pick {
		grid-area: when;
	}
	.missing,
	.empty a {
		display: grid;
		place-items: center;
		min-height: 48px;
		padding: 0 1.5rem;
		border-radius: 99px;
		background: var(--color-text);
		color: var(--color-surface);
		font-weight: 700;
		text-decoration: none;
	}
	.missing {
		position: absolute;
		top: 45%;
		left: 50%;
		translate: -50% -50%;
		white-space: nowrap;
	}
	/* On the other day's side, at the foot of the road: just above the row of places. */
	.older {
		top: auto;
		bottom: calc(44px + 1.8rem);
		right: var(--pad);
		left: auto;
		translate: none;
		padding-inline: 1rem;
	}
	.state {
		margin: 2rem var(--pad);
		font-size: 1.0625rem;
	}
	.empty {
		display: grid;
		justify-items: center;
		gap: 1.5rem;
		margin: auto;
		padding: 2rem;
	}
	.empty p {
		margin: 0;
		max-width: 20rem;
		font-size: 1.75rem;
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.02em;
		text-align: center;
		text-wrap: balance;
	}
	@container time (min-width: 43.25rem) {
		.frame {
			grid-template:
				'head stage' auto
				'what stage' auto
				'when stage' 1fr / 23rem minmax(0, 1fr);
		}
		.sport {
			margin: 1.25rem 1.5rem 0.75rem;
		}
		.what {
			grid-auto-flow: row;
			padding: 0 1.5rem;
		}
		.what button {
			grid-template-columns: 64px 1fr;
			justify-items: start;
			align-items: center;
			gap: 1rem;
			min-height: 84px;
			padding-inline: 1.25rem;
			font-size: 1.375rem;
		}
		.what svg {
			width: 64px;
			height: 44px;
		}
		.score div {
			padding-block: 1.5rem 1rem;
		}
		dt {
			font-size: 1.25rem;
		}
		/* Two times with hours fit side by side in what the choices leave. */
		dd {
			font-size: clamp(2.25rem, (100cqw - 23rem) * 0.112, 5.5rem);
		}
	}
	/* With room beside the name it stands right under the score it is about. */
	@media (min-height: 481px) {
		@container time (min-width: 43.25rem) {
			.older {
				top: 1.25rem;
				bottom: auto;
			}
		}
	}
	/* A small phone: less air, so the three days stay in sight. */
	@media (max-height: 700px) {
		.sport {
			margin-block: 0;
		}
		.what {
			padding-block: 0.25rem 0.5rem;
		}
		.what button {
			min-height: 64px;
			gap: 0;
		}
		.what svg {
			height: 26px;
		}
	}
	/* A phone on its side: small tabs in a row, so the days stay on the screen. */
	@media (max-height: 480px) {
		.sport {
			margin-block: 0.5rem;
		}
		.what {
			grid-auto-flow: column;
		}
		.what button {
			grid-template-columns: none;
			justify-items: center;
			gap: 0.2rem;
			min-height: 76px;
			padding: 0;
			font-size: 1rem;
		}
		.what svg {
			width: 44px;
			height: 30px;
		}
		.score div {
			padding-block: 0.6rem 0.5rem;
		}
		dt {
			font-size: 1rem;
		}
		dd {
			font-size: 2.5rem;
		}
	}
</style>
