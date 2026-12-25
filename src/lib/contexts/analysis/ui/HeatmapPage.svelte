<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts" module>
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { RoadSpot } from '../application/dto';
	import type { MapView } from './map/viewport';

	/**
	 * What the page showed when a road's activity was opened, so Back returns to that road. In
	 * memory only: a place the athlete looked at is never stored and never in the address.
	 */
	let left: Readonly<{
		sport: SportId;
		chosen: number | null;
		view: MapView | null;
		spot: RoadSpot;
	}> | null = null;
</script>

<script lang="ts">
	import { formatNumber } from '$lib/shared-kernel/format';
	// The heatmap, "Watch it grow": every road on one map, and a timeline to play or slide
	// through the months it took. It opens from a small stored overview that a background
	// refresh keeps current; the plan is proposals/heatmap-watch-it-grow.
	import { onMount, untrack } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application, bus, openHeatmapGrow } from '$lib/composition';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { cssChannels, cssColors } from '$lib/ui/css-color';
	import { SPORTS } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		ALL_SPORTS,
		spotAt,
		type ActivityOnRoad,
		type GrowColours,
		type HeatmapOverview
	} from '../application/dto';
	import Sheet from '$lib/ui/Sheet.svelte';
	import GrowMap from './heatmap/GrowMap.svelte';
	import RoadActivities from './heatmap/RoadActivities.svelte';
	import Timeline from './heatmap/Timeline.svelte';
	import {
		kilometres,
		monthName,
		monthOf,
		monthsAt,
		timelineOf,
		wordsAt,
		type Timeline as Months
	} from './heatmap/timeline';
	import { streetDetail } from './heatmap/street-detail';
	import type { MapSize } from './map/viewport';

	/** OpenStreetMap when the athlete turned it on in Settings. */
	let { tiles = null }: { tiles?: TileLayerDto | null } = $props();

	/** What stays here of an overview; its roads move to the drawing worker. */
	type Shown = Readonly<{
		sport: SportId;
		firstMonth: number | null;
		months: number;
		timeline: Months | null;
		undated: HeatmapOverview['undated'];
		home: HeatmapOverview['home'];
		all: HeatmapOverview['all'];
		capped: boolean;
	}>;

	let sport = $state<SportId>(ALL_SPORTS);
	let shown = $state.raw<Shown | null>(null);
	/** Counts the roads handed to the worker, so the map draws again for each. */
	let roads = $state(0);
	/** The chosen month as year * 12 + month; null follows the last one. */
	let chosen = $state<number | null>(null);
	let sports = $state.raw<readonly SportId[]>([]);
	let error = $state('');
	/** Why there are no lines; the months and their numbers still work. */
	let drawError = $state('');
	let preparing = $state(false);
	let moved = $state(false);
	let map = $state<ReturnType<typeof GrowMap>>();

	const timeline = $derived(shown?.timeline ?? null);
	const index = $derived.by(() => {
		if (!timeline) return 0;
		const last = timeline.gain.length - 1;
		return chosen === null ? last : Math.min(last, Math.max(0, chosen - timeline.first));
	});
	const upTo = $derived(shown ? monthsAt(shown, timeline, index) : { known: 0, shown: 0 });
	const words = $derived(timeline ? wordsAt(timeline, index) : null);
	const isEmpty = $derived(shown !== null && !shown.all);

	function choose(next: number) {
		if (timeline) chosen = next >= timeline.gain.length - 1 ? null : timeline.first + next;
	}

	// The worker starts together with the reading below, not after it.
	const opened = openHeatmapGrow();
	const renderer = opened.ok ? opened.value : null;
	if (!opened.ok) drawError = opened.error;
	function colours(): GrowColours {
		const { fresh, ...heat } = cssColors(document.documentElement, {
			once: '--heatmap-heat-1',
			some: '--heatmap-heat-2',
			more: '--heatmap-heat-3',
			often: '--heatmap-heat-4',
			fresh: '--heatmap-new'
		});
		return { heat: Object.values(heat).map(cssChannels), fresh: cssChannels(fresh) };
	}

	/** Street detail of the shown roads; read once the map is zoomed in. */
	let street: ReturnType<typeof streetDetail> | null = null;
	let details = $state(0);
	let streetError = $state('');

	let ticket = 0;
	/** Read one sport's roads and hand them to the worker; what shows now stays until then. */
	async function load(next: SportId) {
		const mine = ++ticket;
		// Only a first build takes long enough to say so.
		const slow = setTimeout(() => (preparing = true), 300);
		try {
			const app = await application();
			const read = await app.getHeatmapOverview(next);
			if (mine !== ticket) return;
			if (!read.ok) {
				error = read.error;
				return;
			}
			const { id, firstMonth, months, undated, home, all, pieces, capped } = read.value;
			error = '';
			// A new sport opens where its own rides are.
			if (shown && shown.sport !== next) moved = false;
			const facts = {
				sport: next,
				firstMonth,
				months,
				timeline: timelineOf(read.value, monthOf(new Date())),
				undated,
				home,
				all,
				capped
			};
			// Moves the buffers away, so everything the page keeps is taken out first.
			renderer?.setRoads(read.value, colours());
			street?.close();
			street = streetDetail({
				pieces,
				read: (piece) => app.getHeatmapDetail(id, piece),
				give(detail) {
					renderer?.setDetail(detail);
					details++;
				},
				fail: (reason) => (streetError = reason)
			});
			streetError = '';
			roads++;
			shown = facts;
			const listed = await app.listHeatmapSports();
			if (mine === ticket && listed.ok) sports = listed.value;
		} catch (cause) {
			if (mine === ticket) error = String(cause);
		} finally {
			clearTimeout(slow);
			if (mine === ticket) preparing = false;
		}
	}

	/* ---- the activities behind a road ---- */
	let roadOpen = $state(false);
	let spot = $state.raw<RoadSpot | null>(null);
	let onRoad = $state.raw<Result<readonly ActivityOnRoad[]> | null>(null);
	/** Where the map looks now, and where it opens after Back. */
	let view: MapView | null = null;
	let resume = $state.raw<MapView | null>(null);
	/** The map shows one month's roads, so later activities stay out; undated ones show last. */
	const until = $derived(timeline && chosen !== null ? timeline.first + index : null);
	const byThen = $derived.by((): typeof onRoad => {
		if (!onRoad?.ok || until === null) return onRoad;
		const last = until;
		return {
			ok: true,
			value: onRoad.value.filter(({ at }) => at !== null && monthOf(new Date(at)) <= last)
		};
	});
	async function ask(place: RoadSpot) {
		spot = place;
		onRoad = null;
		roadOpen = true;
		const answer = await application()
			.then((app) => app.activitiesOnRoad.find(sport, place))
			.catch((cause: unknown) => ({ ok: false as const, error: String(cause) }));
		if (spot === place) onRoad = answer;
	}

	let started = false;
	afterNavigate(({ type }) => {
		if (started) return;
		started = true;
		const back = type === 'popstate' ? left : null;
		left = null;
		if (back) ({ sport, chosen, view: resume } = back);
		void load(sport).then(() => {
			if (back && shown?.all) void ask(back.spot);
		});
	});
	onMount(() => {
		// An import or a ride brought new roads: the view and the chosen month stay.
		const off = bus.on('HeatmapRefreshed', () => {
			void application().then((app) => app.activitiesOnRoad.close());
			void load(untrack(() => sport));
		});
		return () => {
			ticket++;
			spot = null;
			off();
			void application().then((app) => app.activitiesOnRoad.close());
			street?.close();
			renderer?.close();
		};
	});

	/* ---- the second level ---- */
	let sportOpen = $state(false);
	let monthsOpen = $state(false);
	const label = (id: SportId) => SPORTS[id]?.label ?? 'All sports';
	const choices = $derived([
		ALL_SPORTS,
		...Object.keys(SPORTS).filter((id) => id === sport || sports.includes(id))
	]);
	function chooseSport(id: SportId) {
		sport = id;
		sportOpen = false;
		void load(id);
	}
	function goTo(place: 'home' | 'all') {
		sportOpen = false;
		if (place === 'home') map?.goHome();
		else if (shown?.all) map?.goTo(shown.all);
	}
	const counted = (count: number, one: string, more: string) =>
		`${formatNumber(count)} ${count === 1 ? one : more}`;
</script>

{#snippet icon(d: string)}
	<svg
		viewBox="0 0 24 24"
		width="24"
		height="24"
		fill="none"
		stroke="currentColor"
		stroke-width="2.2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path {d} />
	</svg>
{/snippet}

<div class="heatmap">
	<div class="page">
		<h1 class="visually-hidden">Heatmap</h1>
		<div class="picture">
			<GrowMap
				bind:this={map}
				bind:moved
				{renderer}
				{roads}
				{tiles}
				{details}
				known={upTo.known}
				shown={upTo.shown}
				{resume}
				mark={spot}
				ontap={(x, y, reach) => ask(spotAt(x, y, reach))}
				onlook={(at: MapView, size: MapSize) => {
					view = at;
					street?.want(at, size);
				}}
				home={shown ? shown.home : preparing || error ? null : undefined}
				onfail={(reason) => (drawError = reason)}
			/>
			{#if error}
				<div class="message" role="alert">
					<h2>The map can’t be read</h2>
					<p>{error}</p>
					<button type="button" class="action" onclick={() => load(sport)}>Try again</button>
				</div>
			{:else if preparing && !shown}
				<div class="message" role="status"><h2>Preparing your map…</h2></div>
			{:else if isEmpty}
				<div class="message">
					<h2>Every ride lights up a road</h2>
					<a class="action" href="{resolve('/settings')}#import">Import rides</a>
				</div>
			{:else if shown}
				<div class="tools">
					<button
						type="button"
						class="pill"
						aria-haspopup="dialog"
						onclick={() => (sportOpen = true)}
					>
						{@render icon(
							'M4 8h9M19 8h1M4 16h1M11 16h9M18.6 8a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0M10.6 16a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0'
						)}
						{label(sport)}
					</button>
					{#if moved}
						<button type="button" class="round" aria-label="Back" onclick={() => map?.goHome()}>
							{@render icon('M9 7 4 12l5 5M4.5 12H15a5 5 0 0 1 5 5v1')}
						</button>
					{/if}
					<div class="zoom">
						<button
							type="button"
							class="round"
							aria-label="Zoom out"
							onclick={() => map?.zoomOut()}
						>
							{@render icon('M5 12h14')}
						</button>
						<button type="button" class="round" aria-label="Zoom in" onclick={() => map?.zoomIn()}>
							{@render icon('M12 5v14M5 12h14')}
						</button>
					</div>
				</div>
				<div class="says">
					{#if words}
						<h2>
							<button type="button" aria-haspopup="dialog" onclick={() => (monthsOpen = true)}>
								{words.name}
							</button>
						</h2>
						<p>{words.roads}</p>
						<p class:new={words.isNew}>{words.news}</p>
					{:else}
						<h2>Your roads</h2>
						<p>{kilometres(shown.undated.km)} km of roads</p>
					{/if}
					{#if drawError}
						<p role="alert">The map can’t be drawn: {drawError} Reload the page to try again.</p>
					{/if}
					{#if streetError}
						<p role="alert">Streets show less exactly: {streetError}</p>
					{/if}
				</div>
			{/if}
		</div>
		{#if timeline && !isEmpty && !error}
			<Timeline {timeline} {index} onchoose={choose} />
		{/if}
	</div>
</div>

<Sheet title="Sport" bind:open={sportOpen}>
	<fieldset>
		<legend class="visually-hidden">Sport</legend>
		{#each choices as id (id)}
			<label class="row">
				<input
					type="radio"
					name="heatmap-sport"
					value={id}
					checked={sport === id}
					onchange={() => chooseSport(id)}
				/>
				{label(id)}
			</label>
		{/each}
	</fieldset>
	<h3>Go to</h3>
	<button type="button" class="row" onclick={() => goTo('home')}>Where I ride most</button>
	<button type="button" class="row" onclick={() => goTo('all')}>Everywhere</button>
	{#if shown?.undated.activities}
		<p class="note">No date: {counted(shown.undated.activities, 'activity', 'activities')}</p>
	{/if}
	{#if shown?.capped}
		<p class="note">Too many points: the newest roads may be missing.</p>
	{/if}
</Sheet>

<Sheet title="On this road" bind:open={roadOpen} onclose={() => (spot = null)}>
	{#if spot}
		{@const place = spot}
		<RoadActivities found={byThen} onleave={() => (left = { sport, chosen, view, spot: place })} />
	{/if}
</Sheet>

<Sheet title="Months" bind:open={monthsOpen}>
	{#if timeline && monthsOpen}
		<table>
			<thead>
				<tr>
					<th scope="col">Month</th>
					<th scope="col">New km</th>
					<th scope="col">Total km</th>
				</tr>
			</thead>
			<tbody>
				{#each timeline.gain.map((_, i) => timeline.gain.length - 1 - i) as i (i)}
					<tr>
						<th scope="row">{monthName(timeline.first + i)}</th>
						<td>{kilometres(timeline.gain[i])}</td>
						<td>{kilometres(timeline.total[i])}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</Sheet>

<style>
	.heatmap {
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		container: heatmap / inline-size;
		color: var(--heatmap-ink);
		background: var(--heatmap-land-1);
	}
	.page {
		--pad: 1.25rem;
		display: flex;
		flex-direction: column;
		height: 100%;
	}
	.picture {
		position: relative;
		flex: 1;
		min-height: 0;
		isolation: isolate;
	}
	.tools {
		position: absolute;
		inset: 0.75rem var(--pad) auto;
		display: flex;
		gap: 0.5rem;
		pointer-events: none;
	}
	.tools > * {
		pointer-events: auto;
	}
	.pill,
	.zoom,
	.tools .round {
		border: 0;
		border-radius: 99px;
		background: var(--heatmap-tool);
		color: var(--heatmap-ink);
	}
	.pill {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		padding: 0 1rem 0 0.8rem;
		font: inherit;
		font-weight: 650;
		white-space: nowrap;
		cursor: pointer;
	}
	.round {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		cursor: pointer;
		touch-action: manipulation;
	}
	.zoom {
		display: flex;
		margin-inline-start: auto;
	}
	.picture :is(button, a):focus-visible {
		outline: 3px solid var(--heatmap-play);
		outline-offset: 2px;
	}
	.says {
		position: absolute;
		top: 4.25rem;
		left: var(--pad);
		right: var(--pad);
		pointer-events: none;
	}
	/* Words straight on the map keep a rim of the land. */
	.says > * {
		-webkit-text-stroke: 6px var(--heatmap-land-1);
		paint-order: stroke fill;
	}
	.says h2 {
		margin: 0;
		font-size: 2.5rem;
		font-weight: 750;
		line-height: 1;
		letter-spacing: -0.04em;
	}
	.says button {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		text-align: start;
		-webkit-text-stroke: inherit;
		paint-order: inherit;
		cursor: pointer;
		pointer-events: auto;
	}
	/* Some languages write months small; here the month is the title. */
	.says button {
		display: inline-block;
	}
	.says button::first-letter {
		text-transform: uppercase;
	}
	.says p {
		margin: 0.4rem 0 0;
		font-size: 1.125rem;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}
	.says .new {
		color: var(--heatmap-new);
	}
	.message {
		position: absolute;
		inset: 0;
		display: grid;
		align-content: center;
		justify-items: start;
		gap: 1.25rem;
		box-sizing: border-box;
		width: min(100%, 26rem);
		margin: auto;
		padding: var(--pad);
	}
	.message h2 {
		margin: 0;
		font-size: 2.5rem;
		font-weight: 750;
		line-height: 1.02;
		letter-spacing: -0.04em;
		text-wrap: balance;
	}
	.message p {
		margin: 0;
	}
	.action {
		display: grid;
		place-items: center;
		width: 100%;
		min-height: 54px;
		border: 0;
		border-radius: 99px;
		background: var(--heatmap-play);
		color: var(--heatmap-strip);
		font: inherit;
		font-size: 1.0625rem;
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
	}
	/* ---- sheets follow the color scheme ---- */
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		box-sizing: border-box;
		width: 100%;
		min-height: 60px;
		padding: 0;
		border: 0;
		border-bottom: 1px solid var(--color-border);
		border-radius: 0;
		background: none;
		color: var(--color-text);
		font: inherit;
		font-size: 1.0625rem;
		font-weight: 600;
		text-align: start;
		cursor: pointer;
	}
	.row input {
		width: 24px;
		height: 24px;
		margin: 0;
		accent-color: var(--action);
	}
	h3 {
		margin: 1.75rem 0 0;
		font-size: 1.125rem;
	}
	.note {
		margin: 1.25rem 0 0;
		color: var(--color-muted);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--color-border);
		text-align: end;
	}
	th:first-child {
		text-align: start;
	}
	@container heatmap (min-width: 43.25rem) {
		.page {
			--pad: 2rem;
		}
		.says {
			top: 5.5rem;
			right: auto;
			max-width: 24rem;
		}
		.says h2 {
			font-size: 4.25rem;
		}
		.says p {
			font-size: 1.375rem;
		}
	}
	/* A phone on its side: the words sit beside the buttons. */
	@media (max-height: 480px) {
		.says {
			top: 3.75rem;
		}
		.says h2 {
			font-size: 1.75rem;
		}
		.says p {
			margin-top: 0.15rem;
			font-size: 1rem;
		}
	}
</style>
