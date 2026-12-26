<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The Time machine "Sunny side": you today against you on any day of the last year, in numbers,
	// on a known climb or race, in how long you hold an effort, and in two bottles. The picture
	// stands first with the answer in words; the panel under it on a phone and to its right on a
	// wide screen holds the tabs, the places, the year and the three buttons. Ported from
	// docs/prototypes/time-machine/1-sunny-side.html.
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import { formatClock } from '$lib/shared-kernel/units';
	import { getSport, type Sport, type SportId } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		effortScale,
		figuresOn,
		firstKnownDay,
		hasEffortScale,
		holdTime,
		knownOn,
		loadOn,
		placesFor,
		placeSeconds,
		quickDays,
		sideOn,
		type Side,
		type TimeMachine
	} from '../../application/queries/time-machine';
	import SportIcon from '../athlete/SportIcon.svelte';
	import BottlesView from './BottlesView.svelte';
	import DayPicker from './DayPicker.svelte';
	import HowLongView from './HowLongView.svelte';
	import NumbersView from './NumbersView.svelte';
	import RoadView from './RoadView.svelte';
	import { poster } from './places';
	import { STEPS, strip } from './road';
	import { bottleWords, climbWords, longWords, numbersWords, type Words } from './answer';
	import { bandName, rows, thanText, thenText, timeText } from './words';

	let {
		result,
		sports,
		sport,
		onSport
	}: {
		/** Null while the read is still running. */
		result: Result<TimeMachine> | null;
		/** The sports to choose from. */
		sports: readonly Sport[];
		/** The chosen sport. */
		sport: SportId;
		/** Called when another sport is chosen. */
		onSport: (id: SportId) => void;
	} = $props();

	/** The four tabs. */
	type Tab = 'numbers' | 'road' | 'howLong' | 'bottles';
	/** How many steps the hand of "How long" has. */
	const EFFORT_STEPS = 200;
	/** The tab the athlete asked for. */
	let wanted = $state<Tab>('numbers');
	/** A known tab name in the address opens it; anything else is ignored. */
	$effect(() => {
		const name = page.url.hash.slice(1) as Tab;
		if (['numbers', 'road', 'howLong', 'bottles'].includes(name)) wanted = name;
	});
	/** The chosen place per sport; the first one until then. */
	let placeOf = $state<Record<SportId, string>>({});
	/** The middle of the scale: near threshold, where a few watts change the time most. */
	let effortStep = $state(EFFORT_STEPS / 2);
	/** The other day; null until one is chosen. */
	let picked = $state<number | null>(null);
	/** Starts the race on the road again. */
	let start = $state.raw({ race: true });
	/** The effort the How long picture reports, for the words. */
	let longEffort = $state<{ output: number; band: number } | null>(null);
	/** The words lag a drag: they update on release or 500 ms after the last step. */
	let saidDay = $state<number | null>(null);
	/** The effort the words speak about. */
	let saidEffort = $state<{ output: number; band: number } | null>(null);
	/** Whether the words have spoken before. */
	let announced = false;
	/** A new tab speaks its words as soon as its picture reports them. */
	let freshTab = false;

	/** The last year; null until it is read. */
	const data = $derived(result?.ok ? result.value : null);
	/** Without an earlier day there is nobody to meet. */
	const past = $derived(data && data.from < data.today ? data.sports[sport]! : null);
	/** Whether the sport is measured in watts. */
	const watts = $derived(past?.unit === 'watts');
	/** The first day on which the sport is known. */
	const first = $derived(data ? firstKnownDay(data, sport) : null);
	/** The days with their own button. */
	const quick = $derived(data ? quickDays(data) : null);
	/** A sport without any known day still shows the numbers of all sports together. */
	const canPick = (day: number) => first === null || (past !== null && knownOn(past, day));
	/** The day the page opens with. */
	const opening = $derived(
		data === null
			? 0
			: quick?.yearAgo != null && canPick(quick.yearAgo)
				? quick.yearAgo
				: (first ?? data.from)
	);
	/** The day that is compared with today. */
	const day = $derived(data ? Math.min(data.today - 1, Math.max(data.from, picked ?? opening)) : 0);
	/** What the athlete can do today. */
	const now = $derived(data && past ? sideOn(data, sport, data.today) : null);
	/** What the athlete could do on the other day. */
	const then = $derived(data && past ? sideOn(data, sport, day) : null);
	/** The other day in words. */
	const other = $derived(data ? thenText(day, data.today) : '');

	/** The climbs or races of this sport. */
	const places = $derived(placesFor(sport));
	/** The chosen climb or race. */
	const place = $derived(places.find(({ id }) => id === placeOf[sport]) ?? places[0]);
	/** The tabs that this sport has. */
	const tabs = $derived.by((): { id: Tab; name: string }[] => [
		{ id: 'numbers', name: 'Numbers' },
		...(places.length ? [{ id: 'road' as const, name: watts ? 'Climbs' : 'Races' }] : []),
		...(past && hasEffortScale(past) ? [{ id: 'howLong' as const, name: 'How long' }] : []),
		{ id: 'bottles', name: 'Bottles' }
	]);
	/** The tab that is open. */
	const tab = $derived(tabs.some(({ id }) => id === wanted) ? wanted : 'numbers');

	/* ---- the picture's day, and the words' day a drag behind ---- */
	const wordsDay = $derived(saidDay ?? day);
	/** What the athlete could do on the day the words speak about. */
	const thenWords = $derived(data && past ? sideOn(data, sport, wordsDay) : null);
	/** That day inside a sentence. */
	const thanWords = $derived(data ? thanText(wordsDay, data.today) : '');
	$effect(() => {
		const currentDay = day;
		const currentEffort = longEffort;
		if (!announced || freshTab) {
			announced = true;
			freshTab = false;
			saidDay = currentDay;
			saidEffort = currentEffort;
			return;
		}
		const timer = setTimeout(() => {
			saidDay = currentDay;
			saidEffort = currentEffort;
		}, 500);
		return () => clearTimeout(timer);
	});
	/** On a release, a jump or a choice, the words speak at once. */
	function announceNow() {
		saidDay = day;
		saidEffort = longEffort;
	}

	/* ---- what the open tab shows ---- */
	const table = $derived(
		tab === 'numbers' && data && now && then
			? rows(figuresOn(data, sport, now), figuresOn(data, sport, then), data.sports[sport]!.unit)
			: []
	);
	/** The time someone needs for the chosen climb or race. */
	const seconds = (side: Side | null) =>
		tab === 'road' && past && side && place ? placeSeconds(past, side, place) : null;
	/** The time today, in seconds. */
	const nowSeconds = $derived(seconds(now));
	/** The time on the other day, in seconds. */
	const thenSeconds = $derived(seconds(then));
	/** The zones of today for "How long"; null without a threshold. */
	const scale = $derived(tab === 'howLong' && past && now ? effortScale(past, now) : null);
	/** What the Numbers compare on the words' day. */
	const wordsTable = $derived(
		tab === 'numbers' && data && now && thenWords
			? rows(
					figuresOn(data, sport, now),
					figuresOn(data, sport, thenWords),
					data.sports[sport]!.unit
				)
			: []
	);
	/** The fittest day of the shown year, the bottles' height scale. */
	const most = $derived(data ? Math.max(0, ...data.days.map((entry) => entry.fitness ?? 0)) : 0);

	/** The words on the picture. */
	const words = $derived.by((): Words => {
		if (!data || !now || !past) return { line: '', big: '', more: [] };
		if (tab === 'numbers') return numbersWords(wordsTable, thanWords);
		if (tab === 'road' && place) {
			const thenSecondsWords = thenWords ? placeSeconds(past, thenWords, place) : null;
			return climbWords(
				place,
				placeSeconds(past, now, place),
				thenSecondsWords,
				watts === true && thenSecondsWords !== null && thenWords!.todaysWeight
			);
		}
		if (tab === 'howLong') {
			const effort = saidEffort;
			if (!effort) return { line: '', big: '--', more: [] };
			const text = watts
				? `${Math.round(effort.output)} W`
				: `${formatClock(1000 / effort.output)} /km`;
			const holdNow = now.curve ? holdTime(now.curve, effort.output) : null;
			const holdThen = thenWords?.curve ? holdTime(thenWords.curve, effort.output) : null;
			return longWords(text, bandName(effort.band), holdNow, holdThen, thanWords);
		}
		return bottleWords(loadOn(data, data.today), loadOn(data, wordsDay), thanWords);
	});

	/** What today lacks for the open tab; it is entered on Athlete. */
	const missing = $derived.by(() => {
		if (!now || tab === 'numbers' || tab === 'bottles') return null;
		const threshold = watts ? 'Add your FTP' : 'Add your threshold pace';
		if (tab === 'howLong') return now.threshold === null || !scale ? threshold : null;
		if (now.curve === null) return threshold;
		return watts && now.weightKg === null ? 'Add your weight' : null;
	});

	/* ---- the places, for the panel ---- */
	const placeRows = $derived.by(() => {
		if (tab !== 'road' || !past || !now || !then) return [];
		// All the times are worked out only while these rows are shown.
		return places.map((option) => {
			const [a, b] = [placeSeconds(past, now, option), placeSeconds(past, then, option)];
			const better = a !== null && (b === null || a <= b) ? a : b;
			return { id: option.id, name: option.name, better };
		});
	});
	/** The row of places on the page. */
	let chips = $state<HTMLElement>();
	$effect(() => {
		void place?.id;
		// Not scrollIntoView: that could move the page as well.
		const chip = chips?.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (chips && chip)
			chips.scrollTo({ left: chip.offsetLeft - (chips.clientWidth - chip.offsetWidth) / 2 });
	});

	/* ---- choosing ---- */
	function chooseSport(id: SportId) {
		// The day stays, unless the other sport has nothing to show for it.
		if (data && picked !== null && !knownOn(data.sports[id]!, picked))
			picked = firstKnownDay(data, id) ?? picked;
		onSport(id);
		start = { race: true };
		announceNow();
	}
	/** Opens a tab. */
	function chooseTab(id: Tab) {
		wanted = id;
		start = { race: true };
		freshTab = true;
		announceNow();
	}
	/** The row of tabs on the page. */
	let tablist = $state<HTMLElement>();
	/** The height of the words, in pixels. */
	let low = $state(0);
	/** Lets the keyboard go from tab to tab. */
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
	/** Follows a finger that slides to another day. */
	function drag(to: number) {
		picked = to;
		if (start.race) start = { race: false };
	}
	/** Jumps to a day, and starts a new race. */
	function jump(to: number) {
		picked = to;
		start = { race: true };
		announceNow();
	}
	/** Chooses a climb or race. */
	function choosePlace(id: string) {
		placeOf[sport] = id;
		start = { race: true };
	}
	/** The sport whose icon is shown. */
	const iconSport = $derived(getSport(sport).ok ? sport : 'ride');
	/** The words take the poster's ink on Climbs and the athlete's on Bottles. */
	const artInk = $derived(
		tab === 'road' && place
			? `var(--poster-${place.id}-ink)`
			: tab === 'bottles'
				? 'var(--athlete-ink)'
				: 'var(--time-ink)'
	);
	/** The color behind the picture. */
	const artSky = $derived(
		tab === 'road' && place ? `var(--poster-${place.id}-sky-1)` : 'var(--time-sky)'
	);
	/** A place's poster as a small thumbnail for the wide place rows. */
	const thumb = (id: string) => poster(id, 60, 44);
</script>

<div class="time">
	{#if result === null}
		<p class="state" role="status">Loading…</p>
	{:else if !result.ok}
		<p class="state" role="alert">{result.error}</p>
	{:else if !data || !past || !quick}
		<div class="empty">
			<h1 class="visually-hidden">Time machine</h1>
			<p>Ride for a month, then meet yourself here</p>
			<a class="go" href={resolve('/activities')}>Activities</a>
		</div>
	{:else}
		<div class="frame">
			<div
				class="art"
				id="time-stage"
				role="tabpanel"
				aria-labelledby="time-tab-{tab}"
				style:color={artInk}
				style:background={artSky}
			>
				<div class="says" aria-live="polite" bind:clientHeight={low}>
					<p class="line">{words.line}</p>
					<h1><span class="visually-hidden">Time machine: </span>{words.big}</h1>
					{#each words.more as more (more)}
						<p class="more">{more}</p>
					{/each}
				</div>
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
				{#if tab === 'numbers'}
					<NumbersView {low} rows={table} {other} sport={iconSport} />
				{:else if tab === 'road' && place}
					<RoadView {low} sport={iconSport} {place} now={nowSeconds} then={thenSeconds} {start} />
				{:else if tab === 'howLong' && now && then}
					<HowLongView
						{low}
						sport={iconSport}
						unit={past.unit}
						{now}
						{then}
						{scale}
						step={effortStep}
						last={EFFORT_STEPS}
						than={thanWords}
						onStep={(step) => (effortStep = step)}
						onEffort={(effort) => (longEffort = effort)}
						onRelease={announceNow}
					/>
				{:else if tab === 'bottles'}
					<BottlesView
						{low}
						sport={iconSport}
						now={loadOn(data, data.today)}
						then={loadOn(data, day)}
						{other}
						{most}
					/>
				{/if}
				{#if missing}<a class="go missing" href={resolve('/athlete')}>{missing}</a>{/if}
			</div>
			<div class="panel">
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
							{name}
						</button>
					{/each}
				</div>
				{#if tab === 'road'}
					<div class="spots" role="group" aria-label="Where" bind:this={chips}>
						{#each placeRows as row (row.id)}
							{@const scene = thumb(row.id)}
							<button
								type="button"
								aria-pressed={row.id === place?.id}
								onclick={() => choosePlace(row.id)}
							>
								<svg class="thumb" viewBox="0 0 60 44" aria-hidden="true">
									{#each scene.art as { shapes, clip }, index (index)}
										{#if clip}
											<clipPath id="thumb-{row.id}-{index}"><path d={clip} /></clipPath>
											<g clip-path="url(#thumb-{row.id}-{index})"><Shapes {shapes} /></g>
										{:else}
											<Shapes {shapes} />
										{/if}
									{/each}
									<path d={strip(scene, STEPS, 0)} fill="var(--poster-{row.id}-road)" />
									<Shapes shapes={scene.flag} />
									<Shapes shapes={scene.fore} />
								</svg>
								<span>{row.name}</span>
								<b>{row.better === null ? '--' : timeText(row.better)}</b>
							</button>
						{/each}
					</div>
				{/if}
				<div class="pick">
					<DayPicker
						{data}
						{day}
						{quick}
						{canPick}
						sport={iconSport}
						onDrag={drag}
						onQuick={jump}
						onRelease={announceNow}
					/>
				</div>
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
		line-height: 1.4;
	}
	.time,
	.time :global(*) {
		box-sizing: border-box;
		min-width: 0;
	}
	.time :global(button) {
		touch-action: manipulation;
	}
	.frame {
		flex: 1;
		display: grid;
		grid-template: 'art' auto 'panel' auto / minmax(0, 1fr);
	}
	.art {
		grid-area: art;
		position: relative;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		/* A share of the height between the page switch and the tab bar, at least 26.875rem;
		   it grows when the numbers need more rows. */
		min-height: max(26.875rem, calc((100dvh - var(--switch-height) - 3.5rem - 1px) * 0.62));
	}
	.says {
		position: relative;
		z-index: 1;
		padding: 0.6rem var(--pad) 0;
		pointer-events: none;
	}
	.says .line {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding-right: 100px;
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.2;
	}
	.says h1 {
		max-width: 80%;
		font-size: clamp(2.1rem, 11cqw, 2.75rem);
		font-weight: 750;
		line-height: 1;
		letter-spacing: -0.04em;
		text-wrap: balance;
	}
	.says .more {
		margin-top: 0.4rem;
		font-size: 1.0625rem;
	}
	.sport {
		position: absolute;
		z-index: 2;
		top: 0.6rem;
		right: var(--pad);
		display: flex;
		gap: 2px;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 99px;
		background: color-mix(in srgb, var(--poster-paper) 60%, transparent);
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
		color: var(--time-ink);
		font-weight: 600;
	}
	.sport input:checked + span {
		background: var(--time-ink);
		color: var(--poster-paper);
	}
	.sport input:focus-visible + span {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.panel {
		grid-area: panel;
		display: grid;
		align-content: start;
		gap: 0.9rem;
		padding: 0.9rem var(--pad) 1.25rem;
	}
	.what {
		display: flex;
		padding: 4px;
		overflow-x: auto;
		scrollbar-width: none;
		border-radius: 99px;
		background: var(--color-surface-sunken);
	}
	.what button {
		flex: 1 0 auto;
		min-height: 44px;
		padding: 0 0.4rem;
		border: 0;
		border-radius: 99px;
		background: none;
		color: var(--color-text);
		font-weight: 650;
		white-space: nowrap;
	}
	.what [aria-selected='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.spots {
		display: flex;
		gap: 0.5rem;
		margin-inline: calc(var(--pad) * -1);
		padding: 3px var(--pad);
		overflow-x: auto;
		scrollbar-width: none;
	}
	.spots button {
		flex: none;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		padding: 0 1rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface);
		color: var(--color-text);
		font-weight: 600;
		white-space: nowrap;
	}
	.spots .thumb,
	.spots b {
		display: none;
	}
	.spots [aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.missing {
		position: absolute;
		top: 45%;
		left: 50%;
		translate: -50% -50%;
		z-index: 3;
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
			grid-template: 'art panel' minmax(0, 1fr) / minmax(0, 1fr) 26rem;
		}
		.art {
			min-height: 430px;
		}
		.panel {
			max-height: 100dvh;
			overflow-y: auto;
			padding: 1.5rem 1.5rem 2rem;
			gap: 1.25rem;
		}
		.says {
			padding: 1.5rem 2rem 0;
		}
		.says h1 {
			font-size: clamp(3rem, 5.2vw, 4.5rem);
		}
		.says .more {
			font-size: 1.375rem;
		}
		.sport {
			top: 1.5rem;
			right: 2rem;
		}
		.what button {
			min-height: 48px;
			font-size: 1.0625rem;
		}
		.spots {
			display: grid;
			gap: 0;
			margin-inline: 0;
			padding: 0;
			overflow: visible;
		}
		.spots button {
			min-height: 64px;
			padding: 0 0.75rem;
			border-radius: 18px;
			background: none;
			text-align: left;
		}
		.spots .thumb {
			display: block;
			width: 60px;
			height: 44px;
			border-radius: 10px;
		}
		.spots span {
			flex: 1;
		}
		.spots b {
			display: block;
			font-size: 1.1875rem;
		}
		.spots [aria-pressed='true'] {
			background: var(--color-surface-sunken);
			color: var(--color-text);
		}
	}
	/* Low landscape phones: the picture keeps its minimum height and the page scrolls. */
	@media (max-height: 480px) {
		.art {
			min-height: 430px;
		}
		.says h1 {
			font-size: 2rem;
		}
	}
</style>
