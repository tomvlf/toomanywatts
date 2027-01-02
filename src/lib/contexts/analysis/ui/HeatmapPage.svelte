<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Heatmap page: every road the athlete ever used, growing month by month. A tap on a road shows
the activities that used it.
-->
<script lang="ts" module>
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { RoadSpot } from '../application/dto';
	import type { MapView } from './map/viewport';

	/**
	 * What the page showed when a road's activity was opened, so Back returns to that road. In
	 * memory only: a place the athlete looked at is never stored and never in the address.
	 */
	let left: Readonly<{
		/** The chosen sport. */
		sport: SportId;
		/** The chosen month; null for the last one. */
		chosen: number | null;
		/** Where the map looked. */
		view: MapView | null;
		/** The road that was tapped. */
		spot: RoadSpot;
	}> | null = null;
</script>

<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	// The heatmap, "Watch it grow": every road on one map, and a timeline to play or slide
	// through the months it took. It opens from a small stored overview that a background
	// refresh keeps current; the plan is proposals/heatmap-watch-it-grow.
	import { onMount, untrack } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application, bus, openHeatmapGrow } from '$lib/composition';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { EMPTY } from '$lib/ui/art/empty.js';
	import { cssChannels, cssColors } from '$lib/ui/css-color';
	import { SPORTS, sportName } from '$lib/shared-kernel/sports';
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
	import { messages } from './messages';

	/** The page's words. */
	const m = messages();

	/** OpenStreetMap when the athlete turned it on in Settings. */
	let { tiles = null }: { tiles?: TileLayerDto | null } = $props();

	/** What stays here of an overview; its roads move to the drawing worker. */
	type Shown = Readonly<{
		/** The sport. */
		sport: SportId;
		/** The first month with an activity; null without dates. */
		firstMonth: number | null;
		/** How many months there are. */
		months: number;
		/** The months under the map; null when no activity has a date. */
		timeline: Months | null;
		/** The activities without a date. */
		undated: HeatmapOverview['undated'];
		/** The part of the map where it opens. */
		home: HeatmapOverview['home'];
		/** The part of the map that holds all roads. */
		all: HeatmapOverview['all'];
		/** Whether some roads were left out because there were too many. */
		capped: boolean;
	}>;

	/** The chosen sport. */
	let sport = $state<SportId>(ALL_SPORTS);
	/** What is on the map; null until it is read. */
	let shown = $state.raw<Shown | null>(null);
	/** Counts the roads handed to the worker, so the map draws again for each. */
	let roads = $state(0);
	/** The chosen month as year * 12 + month; null follows the last one. */
	let chosen = $state<number | null>(null);
	/** The sports that have roads. */
	let sports = $state.raw<readonly SportId[]>([]);
	/** What went wrong, in words. */
	let error = $state('');
	/** Why there are no lines; the months and their numbers still work. */
	let drawError = $state('');
	/** Whether the map is still being made. */
	let preparing = $state(false);
	/** Whether the athlete moved the map. */
	let moved = $state(false);
	/** The map on the page. */
	let map = $state<ReturnType<typeof GrowMap>>();

	/** The months under the map. */
	const timeline = $derived(shown?.timeline ?? null);
	/** The number of the chosen month. */
	const index = $derived.by(() => {
		if (!timeline) return 0;
		const last = timeline.gain.length - 1;
		return chosen === null ? last : Math.min(last, Math.max(0, chosen - timeline.first));
	});
	/** Which months are drawn, and which of them are no longer new. */
	const upTo = $derived(shown ? monthsAt(shown, timeline, index) : { known: 0, shown: 0 });
	/** The words for the chosen month. */
	const words = $derived(timeline ? wordsAt(timeline, index) : null);
	/** Whether there are no roads at all. */
	const isEmpty = $derived(shown !== null && !shown.all);
	/** The size of the page, for the picture of the empty state. */
	let width = $state(0);
	let height = $state(0);

	/** Goes to another month. */
	function choose(next: number) {
		if (timeline) chosen = next >= timeline.gain.length - 1 ? null : timeline.first + next;
	}

	// The worker starts together with the reading below, not after it.
	const opened = openHeatmapGrow();
	/** Draws the roads in the background; null when it could not start. */
	const renderer = opened.ok ? opened.value : null;
	if (!opened.ok) drawError = opened.error;
	/** Reads the colors of the roads from the page. */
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
	/** How many pieces of street detail were read. */
	let details = $state(0);
	/** Why the street detail could not be read, in words. */
	let streetError = $state('');

	/** The number of the newest reading; older answers are ignored. */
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
				/** Hands a loaded piece of detail to the drawing. */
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
	/** The road that was tapped; null when none is. */
	let spot = $state.raw<RoadSpot | null>(null);
	/** The activities on that road; null while they are searched. */
	let onRoad = $state.raw<Result<readonly ActivityOnRoad[]> | null>(null);
	/** Where the map looks now, and where it opens after Back. */
	let view: MapView | null = null;
	/** Where the map opens after going back. */
	let resume = $state.raw<MapView | null>(null);
	/** The map shows one month's roads, so later activities stay out; undated ones show last. */
	const until = $derived(timeline && chosen !== null ? timeline.first + index : null);
	/** The same activities, but only up to the chosen month. */
	const byThen = $derived.by((): typeof onRoad => {
		if (!onRoad?.ok || until === null) return onRoad;
		const last = until;
		return {
			ok: true,
			value: onRoad.value.filter(({ at }) => at !== null && monthOf(new Date(at)) <= last)
		};
	});
	/** Looks for the activities on a road. */
	async function ask(place: RoadSpot) {
		spot = place;
		onRoad = null;
		roadOpen = true;
		const answer = await application()
			.then((app) => app.activitiesOnRoad.find(sport, place))
			.catch((cause: unknown) => ({ ok: false as const, error: String(cause) }));
		if (spot === place) onRoad = answer;
	}

	/** Whether the page has begun. */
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
	/** Whether the list of months is open. */
	let monthsOpen = $state(false);
	/** The name of a sport. */
	const label = (id: SportId) => {
		const desc = SPORTS[id];
		return desc ? sportName(desc.id, desc.label) : m.all_sports;
	};
	/** The sports to choose from. */
	const choices = $derived([
		ALL_SPORTS,
		...Object.keys(SPORTS).filter((id) => id === sport || sports.includes(id))
	]);
	/** Shows the roads of another sport. */
	function chooseSport(id: SportId) {
		sport = id;
		sportOpen = false;
		void load(id);
	}
	/** Goes to where the athlete rides most, or shows all roads. */
	function goTo(place: 'home' | 'all') {
		sportOpen = false;
		if (place === 'home') map?.goHome();
		else if (shown?.all) map?.goTo(shown.all);
	}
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

<div class={['heatmap', { night: isEmpty }]} bind:clientWidth={width} bind:clientHeight={height}>
	{#if isEmpty && width > 0 && height > 0}
		<Drawing
			art={EMPTY.glow(width, height, width > 700)}
			box={[0, 0, width, height]}
			class="fill"
		/>
	{/if}
	<div class="page">
		<h1 class="visually-hidden">{m.heatmap}</h1>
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
					<h2>{m.map_cant_be_read}</h2>
					<p>{phrase(error)}</p>
					<button type="button" class="action" onclick={() => load(sport)}>{m.try_again}</button>
				</div>
			{:else if preparing && !shown}
				<div class="message" role="status"><h2>{m.preparing_map}</h2></div>
			{:else if isEmpty}
				<div class="message">
					<h2>{m.every_ride_lights_up}</h2>
					<a class="action" href="{resolve('/settings')}#import">{m.import_rides}</a>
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
						<button type="button" class="round" aria-label={m.back} onclick={() => map?.goHome()}>
							{@render icon('M9 7 4 12l5 5M4.5 12H15a5 5 0 0 1 5 5v1')}
						</button>
					{/if}
					<div class="zoom">
						<button
							type="button"
							class="round"
							aria-label={m.zoom_out}
							onclick={() => map?.zoomOut()}
						>
							{@render icon('M5 12h14')}
						</button>
						<button
							type="button"
							class="round"
							aria-label={m.zoom_in}
							onclick={() => map?.zoomIn()}
						>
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
						<p class={{ new: words.isNew }}>{words.news}</p>
					{:else}
						<h2>{m.your_roads}</h2>
						<p>{m.km_of_roads(kilometres(shown.undated.km))}</p>
					{/if}
					{#if drawError}
						<p role="alert">{phrase(m.map_cant_be_drawn(drawError))}</p>
					{/if}
					{#if streetError}
						<p role="alert">{phrase(m.streets_less_exact(streetError))}</p>
					{/if}
				</div>
			{/if}
		</div>
		{#if timeline && !isEmpty && !error}
			<Timeline {timeline} {index} onchoose={choose} />
		{/if}
	</div>
</div>

<Sheet title={m.sport} bind:open={sportOpen}>
	<fieldset>
		<legend class="visually-hidden">{m.sport}</legend>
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
	<h3>{m.go_to}</h3>
	<button type="button" class="row" onclick={() => goTo('home')}>{m.where_i_ride_most}</button>
	<button type="button" class="row" onclick={() => goTo('all')}>{m.everywhere}</button>
	{#if shown?.undated.activities}
		<p class="note">{m.no_date_count(m.activities_count(shown.undated.activities))}</p>
	{/if}
	{#if shown?.capped}
		<p class="note">{m.too_many_points}</p>
	{/if}
</Sheet>

<Sheet title={m.on_this_road} bind:open={roadOpen} onclose={() => (spot = null)}>
	{#if spot}
		{const place = $derived(spot)}
		<RoadActivities found={byThen} onleave={() => (left = { sport, chosen, view, spot: place })} />
	{/if}
</Sheet>

<Sheet title={m.months} bind:open={monthsOpen}>
	{#if timeline && monthsOpen}
		<table>
			<thead>
				<tr>
					<th scope="col">{m.month}</th>
					<th scope="col">{m.new_km}</th>
					<th scope="col">{m.total_km}</th>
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
		position: relative;
		color: var(--heatmap-ink);
		background: var(--heatmap-land-1);
	}
	.heatmap > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* No roads yet: the first glowing road at night takes the place of the map. */
	.night {
		background: var(--empty-night);
	}
	.night :global(.map) {
		/* display, not visibility: the map's canvases set their own visibility once placed. */
		display: none;
	}
	.night .message {
		inset: 1.5rem auto auto 1.25rem;
		z-index: 1;
		width: min(26rem, calc(100% - 2.5rem));
		margin: 0;
	}
	.night .message .action {
		width: auto;
		padding-inline: 2rem;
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
		.night .message {
			inset: 3rem auto auto 2.2rem;
			width: min(26rem, calc(100% - 4.4rem));
		}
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
