<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	// The Time machine: you today next to you on any day of the last year, in numbers, on a known climb
	// or race, in the power or pace you hold for any time, and in two bottles. The picture stands first
	// with the answer in words; the panel under it on a phone and to its right on a wide screen holds
	// the tabs, the places, the year and the three buttons.
	import { onDestroy, tick } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { observeHeight } from '$lib/ui/height';
	import { EMPTY } from '$lib/ui/art/empty.js';
	import type { Person } from '$lib/ui/art/figure-files';
	import Mini from '$lib/ui/art/Mini.svelte';
	import type { ClimbName } from '$lib/ui/art/scene-view.js';
	import { TIME, type RaceName } from '$lib/ui/art/time.js';
	import { getSport, sportName, type Sport, type SportId } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		figuresOn,
		firstKnownDay,
		knownOn,
		loadOn,
		outputAt,
		placesFor,
		placeSeconds,
		weightCounts,
		quickDays,
		sideOn,
		type Side,
		type TimeMachine
	} from '../../application/queries/time-machine';
	import SportIcon from '$lib/ui/SportIcon.svelte';
	import BottlesView from './BottlesView.svelte';
	import DayPicker from './DayPicker.svelte';
	import NumbersView from './NumbersView.svelte';
	import PowerView from './PowerView.svelte';
	import RoadView from './RoadView.svelte';
	import { timeShelf } from './shelf';
	import { OPENING_SECONDS, openingStop, stopNear, stopsFor } from './power';
	import { bottleWords, climbWords, numbersWords, powerWords, type Words } from './answer';
	import { rows, thanText, thenText, timeText } from './words';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	let {
		result,
		sports,
		sport,
		who = 'man',
		onSport
	}: {
		/** Null while the read is still running. */
		result: Result<TimeMachine> | null;
		/** The sports to choose from. */
		sports: readonly Sport[];
		/** The chosen sport. */
		sport: SportId;
		/** Man or woman, as chosen on the Athlete page. */
		who?: Person;
		/** Called when another sport is chosen. */
		onSport: (id: SportId) => void;
	} = $props();

	/** The size of the page, for the picture of the empty state. */
	let width = $state(0);
	let height = $state(0);
	/** The four tabs. */
	type Tab = 'numbers' | 'road' | 'power' | 'bottles';
	/** The tab the athlete asked for. */
	let wanted = $state<Tab>('numbers');
	/** A known tab name in the address opens it; anything else is ignored. */
	$effect(() => {
		const name = page.url.hash.slice(1) as Tab;
		if (['numbers', 'road', 'power', 'bottles'].includes(name)) wanted = name;
	});
	/** The chosen place per sport; the first one until then. */
	let placeOf = $state<Record<SportId, string>>({});
	/** The duration the athlete chose for Power, in seconds; null until one is chosen. */
	let pickedSeconds = $state<number | null>(null);
	/** The other day; null until one is chosen. */
	let picked = $state<number | null>(null);
	/** Starts the race on the road again. */
	let start = $state.raw({ race: true });
	/** The words lag a drag: they update on release or 500 ms after the last step. */
	let saidDay = $state<number | null>(null);
	/** The duration the words speak about. */
	let saidSeconds = $state<number | null>(null);
	/** Whether the words have spoken before. */
	let announced = false;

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
		{ id: 'numbers', name: m.tab_numbers },
		...(places.length
			? [{ id: 'road' as const, name: places.some(({ up }) => up !== null) ? m.climbs : m.races }]
			: []),
		{ id: 'power', name: watts ? m.stat_power : m.stat_pace },
		{ id: 'bottles', name: m.bottles }
	]);
	/** The tab that is open. */
	const tab = $derived(tabs.some(({ id }) => id === wanted) ? wanted : 'numbers');

	/** The durations to choose from. */
	const stops = $derived(stopsFor(past?.unit ?? 'watts'));
	/** The number of the chosen duration: the nearest one this sport has. */
	const stop = $derived(
		pickedSeconds === null ? openingStop(stops, now?.curve ?? null) : stopNear(stops, pickedSeconds)
	);

	/* ---- the picture's day, and the words' day a drag behind ---- */
	const wordsDay = $derived(saidDay ?? day);
	/** The duration the words speak about, in seconds. */
	const wordsSeconds = $derived(saidSeconds ?? stops[stop] ?? OPENING_SECONDS);
	/** What the athlete could do on the day the words speak about. */
	const thenWords = $derived(data && past ? sideOn(data, sport, wordsDay) : null);
	/** That day inside a sentence. */
	const thanWords = $derived(data ? thanText(wordsDay, data.today) : '');
	$effect(() => {
		const currentDay = day;
		const currentSeconds = stops[stop]!;
		if (!announced) {
			announced = true;
			saidDay = currentDay;
			saidSeconds = currentSeconds;
			return;
		}
		const timer = setTimeout(() => {
			saidDay = currentDay;
			saidSeconds = currentSeconds;
		}, 500);
		return () => clearTimeout(timer);
	});
	/** On a release, a jump or a choice, the words speak at once. */
	function announceNow() {
		saidDay = day;
		saidSeconds = stops[stop]!;
	}

	/* ---- what the open tab shows ---- */
	const table = $derived(
		tab === 'numbers' && data && now && then
			? rows(
					figuresOn(data, sport, now),
					figuresOn(data, sport, then),
					data.sports[sport]!.unit,
					data.sports[sport]!.paceMetres
				)
			: []
	);
	/** The time someone needs for the chosen climb or race. */
	const seconds = (side: Side | null) =>
		tab === 'road' && past && side && place ? placeSeconds(past, side, place) : null;
	/** The time today, in seconds. */
	const nowSeconds = $derived(seconds(now));
	/** The time on the other day, in seconds. */
	const thenSeconds = $derived(seconds(then));
	/** What the Numbers compare on the words' day. */
	const wordsTable = $derived(
		tab === 'numbers' && data && now && thenWords
			? rows(
					figuresOn(data, sport, now),
					figuresOn(data, sport, thenWords),
					data.sports[sport]!.unit,
					data.sports[sport]!.paceMetres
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
		if (tab === 'power')
			return powerWords(
				wordsSeconds,
				outputAt(now, wordsSeconds),
				thenWords && outputAt(thenWords, wordsSeconds),
				past.unit,
				past.paceMetres
			);
		return bottleWords(loadOn(data, data.today), loadOn(data, wordsDay), thanWords);
	});

	/** What today lacks for the open tab; it is entered on Athlete. */
	const missing = $derived.by(() => {
		if (!now || tab === 'numbers' || tab === 'bottles') return null;
		const threshold = watts ? m.add_ftp : m.add_threshold_pace;
		if (now.curve === null) return threshold;
		return tab === 'road' && past && weightCounts(past) && now.weightKg === null
			? m.add_weight
			: null;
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
		announceNow();
	}
	/** The row of tabs on the page. */
	let tablist = $state<HTMLElement>();
	/** The words above the picture. */
	let says = $state<HTMLElement>();
	/** The height of the words, in pixels. */
	let low = $state(0);
	/** How far to the right the last line of the words goes, in pixels. */
	let reach = $state(0);
	$effect(() => {
		if (!says) return;
		return observeHeight(says, (height) => (low = height));
	});
	$effect(() => {
		void [words, low, width];
		if (!says) return;
		reach =
			says.lastElementChild!.getBoundingClientRect().right - says.getBoundingClientRect().left;
	});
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
	/** The painted landscapes and the pictures of you, for all tabs. */
	const shelf = timeShelf();
	onDestroy(() => shelf.lands.clear());
	/** The land of a place, for its small picture. */
	const landOf = (id: string) => TIME.RACES[id as RaceName] ?? (id as ClimbName);
	/** The size of a small picture of a place, in pixels. */
	const [THUMB_W, THUMB_H] = [64, 44];
	/** Whether the places stand below each other with a picture; only then are those painted. */
	const pictures = $derived(width >= 692 && height > 480);
	/** The colors of the picture: its words and the sky behind them. */
	const look = $derived(
		TIME.look(
			tab === 'road' ? 'course' : tab,
			iconSport,
			tab === 'road' && place ? (place.id as ClimbName | RaceName) : undefined
		)
	);
</script>

<div class="time" bind:clientWidth={width} bind:clientHeight={height}>
	{#if result === null}
		<p class="state" role="status">{m.loading}</p>
	{:else if !result.ok}
		<p class="state" role="alert">{phrase(result.error)}</p>
	{:else if !data || !past || !quick}
		{#if width > 0 && height > 0}
			<Drawing
				art={EMPTY.meet(width, height, width > 700)}
				box={[0, 0, width, height]}
				class="fill"
			/>
		{/if}
		<div class="empty">
			<h1 class="visually-hidden">{m.time_machine}</h1>
			<p>{m.ride_for_a_month}</p>
			<a class="go" href={resolve('/activities')}>{m.activities}</a>
		</div>
	{:else}
		<div class="frame">
			<div
				class="art"
				id="time-stage"
				role="tabpanel"
				aria-labelledby="time-tab-{tab}"
				style:--ink={look.ink}
				style:--sky={look.sky}
			>
				<div class="says" aria-live="polite" style:--sports={sports.length} bind:this={says}>
					<p class="line">{words.line}</p>
					<h1><span class="visually-hidden">{m.time_machine_colon}</span>{words.big}</h1>
					{#each words.more as more (more)}
						<p class="more">{more}</p>
					{/each}
				</div>
				<fieldset class="sport">
					<legend class="visually-hidden">{m.sport}</legend>
					{#each sports as option (option.id)}
						<label>
							<input
								type="radio"
								name="time-sport"
								value={option.id}
								checked={sport === option.id}
								onchange={() => chooseSport(option.id)}
								aria-label={sportName(option.id, option.label)}
							/>
							<span>
								<SportIcon
									sport={option.id}
									label={sportName(option.id, option.label)}
									decorative
								/>
							</span>
						</label>
					{/each}
				</fieldset>
				{#if tab === 'numbers'}
					<NumbersView {low} {reach} rows={table} {other} sport={iconSport} {who} {shelf} />
				{:else if tab === 'road' && place}
					<RoadView
						{low}
						sport={iconSport}
						{place}
						now={nowSeconds}
						then={thenSeconds}
						{other}
						{start}
						{who}
						{shelf}
					/>
				{:else if tab === 'power' && now && then}
					<PowerView
						{low}
						sport={iconSport}
						unit={past.unit}
						paceMetres={past.paceMetres}
						{now}
						{then}
						{stops}
						{stop}
						{other}
						{who}
						{shelf}
						onStop={(next) => (pickedSeconds = stops[next]!)}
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
						{who}
						{shelf}
					/>
				{/if}
				{#if missing}<a class="go missing" href={resolve('/athlete')}>{missing}</a>{/if}
			</div>
			<div class="panel">
				<div class="what" role="tablist" aria-label={m.compare} bind:this={tablist}>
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
					<div class="spots" role="group" aria-label={m.where} bind:this={chips}>
						{#each placeRows as row (row.id)}
							<button
								type="button"
								aria-pressed={row.id === place?.id}
								onclick={() => choosePlace(row.id)}
							>
								{#if pictures}
									<Mini
										place={landOf(row.id)}
										steps={[[1, 0.8]]}
										w={THUMB_W}
										h={THUMB_H}
										class="thumb"
									/>
								{/if}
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
		container: time / size;
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		margin-inline: 0;
		overflow-y: auto;
		background: var(--color-bg);
		color: var(--color-text);
		line-height: 1.4;
	}
	.time > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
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
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.art {
		grid-area: art;
		position: relative;
		/* The picture's own width sizes its words; beside the panel it can be narrow. */
		container: art / inline-size;
		flex: 1 1 auto;
		min-height: 0;
		overflow-x: hidden;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		background: var(--sky);
		color: var(--ink);
	}
	/* A name or a value on the picture: light for today, dark for the other day. */
	.art :global(.pin) {
		position: absolute;
		padding: 0 0.75em;
		border-radius: 1rem;
		background: var(--poster-paper);
		color: var(--time-ink);
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1.85;
		white-space: nowrap;
		pointer-events: none;
	}
	.art :global(.pin b) {
		font-weight: 800;
	}
	.art :global(.pin.then) {
		background: var(--time-dusk);
		color: var(--poster-paper);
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
		margin: 0;
		/* The sport switch stands to the right, 46px for each sport; two lines are as high as it is. */
		padding-right: calc(var(--sports, 2) * 46px + 0.5rem);
		text-wrap: balance;
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.2;
	}
	.says h1 {
		max-width: 80%;
		margin: 0;
		font-size: clamp(2.1rem, 11cqw, 2.75rem);
		font-weight: 750;
		line-height: 1;
		letter-spacing: -0.04em;
		text-wrap: balance;
	}
	.says .more {
		width: fit-content;
		margin: 0.4rem 0 0;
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
		flex: 0 0 auto;
		display: grid;
		align-content: start;
		gap: 0.9rem;
		max-height: 100%;
		overflow-y: auto;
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
		position: relative;
		z-index: 1;
		display: block;
		margin: 0;
		padding: 2rem 1.25rem;
		text-align: left;
	}
	.empty p {
		margin: 0 0 1.1rem;
		max-width: 20rem;
		color: var(--empty-ink);
		font-size: 1.85rem;
		font-weight: 800;
		line-height: 1.08;
		letter-spacing: -0.03em;
		text-align: left;
		text-wrap: balance;
	}
	.empty .go {
		background: var(--empty-ink);
		color: var(--poster-paper);
	}
	/* On the fixed-color picture the focus ring keeps the picture's ink, in every scheme. */
	.empty :focus-visible {
		outline-color: var(--empty-ink);
	}
	/* Short phones give the picture less room first; the controls stay in one screen. */
	@container time (max-height: 44rem) and (max-width: 999px) {
		.panel {
			gap: 0.35rem;
			padding: 0.35rem var(--pad) 0.3rem;
		}
		.what button {
			padding-inline: 0.2rem;
		}
		.says {
			padding-top: 0.35rem;
		}
		.says .line {
			min-height: 44px;
		}
		.sport {
			top: 0.35rem;
		}
		/* On one line in every language, so the picture keeps room for its last row. */
		.says h1 {
			font-size: min(2rem, 8cqw);
		}
		.says .more {
			margin-top: 0.1rem;
			font-size: 1rem;
		}
	}
	@container time (min-width: 43.25rem) {
		.empty {
			padding: 3.4rem 2.2rem;
		}
		.empty p {
			max-width: 30rem;
			font-size: 3rem;
		}
		.frame {
			display: grid;
			grid-template: 'art panel' minmax(0, 1fr) / minmax(0, 1fr) clamp(22rem, 46%, 26rem);
		}
		.art {
			min-height: 0;
		}
		.panel {
			max-height: 100%;
			overflow-y: auto;
			padding: 1.5rem 1.5rem 2rem;
			gap: 1.25rem;
		}
		.says {
			padding: 1.5rem 2rem 0;
		}
		.says h1 {
			font-size: clamp(2.1rem, 9.8cqw, 4.5rem);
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
			padding-inline: 0.2rem;
			font-size: min(1.0625rem, 2.05cqw);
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
		.spots :global(.thumb) {
			flex: none;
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
	/* Low landscape phones keep the side panel, but use the compact controls there too. */
	@media (max-height: 480px) {
		.art {
			min-height: 0;
		}
		.says {
			padding: 0.35rem 1.25rem 0;
		}
		.says .line {
			min-height: 44px;
		}
		.says h1 {
			font-size: 1.7rem;
		}
		.says .more {
			margin-top: 0.1rem;
			font-size: 1rem;
		}
		.sport {
			top: 0.35rem;
			right: 1.25rem;
		}
		.panel {
			grid-auto-rows: max-content;
			gap: 0.55rem;
			padding: 0.75rem 1rem;
		}
		.what button {
			min-height: 44px;
		}
		.spots {
			display: flex;
			gap: 0.5rem;
			margin-inline: -1rem;
			padding: 3px 1rem;
			overflow-x: auto;
		}
		.spots button {
			min-height: 44px;
			padding: 0 1rem;
			border-radius: 99px;
			background: var(--color-surface);
			text-align: center;
		}
		.spots b {
			display: none;
		}
		.spots span {
			flex: none;
		}
		.spots [aria-pressed='true'] {
			background: var(--color-text);
			color: var(--color-surface);
		}
	}
</style>
