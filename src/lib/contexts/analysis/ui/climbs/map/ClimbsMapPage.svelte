<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Climbs page: a map with every climb, and a list beside or under it.
-->
<script lang="ts" module>
	import type { MapView } from '../../map/viewport';
	import type { Find, SortKey } from './all-climbs';
	import type { PanelSize } from './ClimbPanel.svelte';

	/**
	 * How the page was left, so Back returns to the same map and list. In memory only: a place
	 * the athlete looked at is never stored and never in the address.
	 */
	let left: Readonly<{
		/** Where the map looked. */
		view: MapView | null;
		/** The chosen place. */
		place: string | null;
		/** How much of the screen the list took. */
		size: PanelSize;
		/** The order of the list. */
		order: SortKey;
		/** What the list of all climbs showed. */
		find: Find | null;
	}> | null = null;
</script>

<script lang="ts">
	// Climbs, "Map and list" (DESIGN.md): the whole catalog and the athlete's own hills on one map,
	// and the athlete's own ones in view as a list over it. The plan is proposals/climbs-map-and-list.
	import { onMount } from 'svelte';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { application, bus } from '$lib/composition';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { formatNumber } from '$lib/shared-kernel/format';
	import Sheet from '$lib/ui/Sheet.svelte';
	import type { AtlasClimb, AtlasGround, ClimbAtlas, ClimbRoad } from '../../../application/dto';
	import type { MapSize } from '../../map/viewport';
	import { sortClimbs } from './all-climbs';
	import AllClimbs from './AllClimbs.svelte';
	import ClimbPanel from './ClimbPanel.svelte';
	import ClimbRows from './ClimbRows.svelte';
	import ClimbSheet from './ClimbSheet.svelte';
	import ClimbsCanvas from './ClimbsCanvas.svelte';
	import { climbsIn, type Free } from './marks';
	import OrderSelect from './OrderSelect.svelte';
	import PlaceBar from './PlaceBar.svelte';
	import { countHere, riddenOf } from './words';
	import { messages } from '../../messages';

	/** The page's words. */
	const m = messages();

	let {
		tiles = null,
		onstart
	}: {
		/** The map pictures from the internet; null when the athlete did not allow them. */
		tiles?: TileLayerDto | null;
		/** Opens the Train page on this climb. */
		onstart: (road: ClimbRoad) => unknown;
	} = $props();

	/** The button that shows all climbs. */
	const EVERYWHERE = 'everywhere';
	/** Whether the athlete rode this climb. */
	const isRidden = ({ rides }: AtlasClimb) => rides > 0;
	/** How many places get a button. */
	const PLACES = 8;

	/** All climbs and regions; null while they are read. */
	let atlas = $state.raw<ClimbAtlas | null>(null);
	/** Land and rivers; null until they are read. */
	let ground = $state.raw<AtlasGround | null>(null);
	/** What went wrong, in words. */
	let error = $state('');
	/** Whether rides are still being searched for climbs. */
	let analyzing = $state(false);
	/** The map on the page. */
	let map = $state<ReturnType<typeof ClimbsCanvas>>();
	/** The width of the page, in pixels. */
	let width = $state(0);
	/** The height of the page, in pixels. */
	let height = $state(0);
	/** A phone on its side: too low for a list over the map. */
	const lying = (width: number, height: number) => width < 900 && width >= 560 && height <= 480;
	/** Whether the phone lies on its side. */
	const short = $derived(lying(width, height));
	/** The list stands beside the map. */
	const wide = $derived(width >= 900 || short);

	/** The pressed place; null after the map was moved. */
	let place = $state<string | null>(null);
	/** An area chosen under "More places" joins the row. */
	let extra = $state<string | null>(null);
	/** How much of the screen the list takes. */
	let size = $state<PanelSize>('half');
	/** The height of the list, in pixels. */
	let panelHeight = $state(0);
	/** Where the map opens after going back. */
	let resume = $state.raw<MapView | null>(null);
	/** Where the map rests; the list follows it. */
	let looking = $state.raw<{ view: MapView; size: MapSize } | null>(null);
	/** The climb under the mouse. */
	let pointed = $state<string | null>(null);
	/** What the list of all climbs shows. */
	let find = $state.raw<Find | null>(null);
	/** The order of the list over the map. */
	let order = $state<SortKey>('often');

	/** All climbs. */
	const climbs = $derived(atlas?.climbs ?? []);
	/** All regions. */
	const areas = $derived(atlas?.areas ?? []);
	/** The regions that have a button. */
	const places = $derived.by(() => {
		const first = areas.slice(0, PLACES);
		const more = areas.find(({ id }) => id === extra);
		return more && !first.includes(more) ? [more, ...first] : first;
	});
	/** The chosen region. */
	const area = $derived(areas.find(({ id }) => id === place));

	/** What the panel, the buttons and the names need of the map. */
	const free = ({ width, height }: MapSize): Free =>
		width >= 900
			? { left: 420, top: 130, right: width - 190, bottom: height - 60 }
			: lying(width, height)
				? { left: 324, top: 76, right: width - 120, bottom: height - 24 }
				: {
						left: 34,
						top: 90,
						right: width - 158,
						bottom: height - Math.min(panelHeight, height * 0.5) - 20
					};
	/** The climbs in the part of the map that is free. */
	const inView = $derived.by(() => {
		if (area) return climbs.filter((climb) => climb.area?.id === area.id);
		if (place === EVERYWHERE) return climbs;
		if (!looking) return [];
		const { left, top, right, bottom } = free(looking.size);
		// A top just outside still has its name or road in view.
		const around = { left: left - 25, top: top - 30, right: right + 130, bottom: bottom + 25 };
		return climbsIn(climbs, looking.view, looking.size, around);
	});
	/** The map shows every climb and the title counts them; the list is the athlete's own. */
	const listed = $derived(sortClimbs(inView.filter(isRidden), order));
	/** The title above the list. */
	const title = $derived(
		!atlas
			? m.climbs
			: (area?.name ?? (place === EVERYWHERE ? m.everywhere : countHere(inView.length)))
	);
	/** The words under the title. */
	const line = $derived.by(() => {
		if (!atlas) return error ? '' : m.loading;
		if (analyzing) return m.analyzing_rides;
		return inView.length ? riddenOf(inView) : m.zoom_out_or_pick;
	});

	/** The part of the map that holds these climbs. */
	function boxOf(list: readonly AtlasClimb[]): AtlasClimb['box'] | null {
		if (!list.length) return null;
		return {
			west: Math.min(...list.map(({ box }) => box.west)),
			north: Math.min(...list.map(({ box }) => box.north)),
			east: Math.max(...list.map(({ box }) => box.east)),
			south: Math.max(...list.map(({ box }) => box.south))
		};
	}
	/** Goes to a place. */
	function go(to: string) {
		place = to;
		if (!areas.slice(0, PLACES).some(({ id }) => id === to) && to !== EVERYWHERE) extra = to;
		const box = boxOf(to === EVERYWHERE ? climbs : climbs.filter((climb) => climb.area?.id === to));
		if (box) map?.show(box);
	}
	/** The map still stands where it opened: the athlete has not moved it or picked a place. */
	let untouched = false;
	/** Where the athlete rides; else on their climbs outside every area; else everything. */
	function openHome() {
		untouched = true;
		const ridden = climbs.filter(isRidden);
		if (areas[0]?.rides) return go(areas[0].id);
		const box = boxOf(ridden);
		if (!box) return go(EVERYWHERE);
		place = null;
		map?.show(box);
	}

	/** The number of the newest reading; older answers are ignored. */
	let ticket = 0;
	/** True while the climbs are being read. */
	let reading = false;
	/** Reads the climbs. */
	async function load() {
		const mine = ++ticket;
		try {
			const app = await application();
			reading = true;
			const read = await app.climbAtlas.read();
			if (mine !== ticket) return;
			reading = false;
			if (!read.ok) {
				error = read.error;
				return;
			}
			const first = !atlas;
			const hadRidden = climbs.some(isRidden);
			error = '';
			atlas = read.value;
			find ??= {
				text: '',
				tab: read.value.climbs.some(isRidden) ? 'yours' : 'all',
				sort: read.value.climbs.some(isRidden) ? 'recent' : 'high'
			};
			// Rides analyzed after the page opened bring the first climbs of one's own.
			if (first ? !resume : untouched && !hadRidden && climbs.some(isRidden)) openHome();
			if (!ground) {
				const land = await app.climbAtlas.ground();
				if (mine === ticket && land.ok) ground = land.value;
			}
			const queue = await app.analysisStatus();
			if (mine === ticket) analyzing = queue.ok && queue.value.pending > 0;
		} catch (cause) {
			if (mine === ticket) error = String(cause);
		}
	}

	/** Shown at once, without reading every climb again. */
	function wished(id: string, wished: boolean) {
		if (atlas)
			atlas = {
				...atlas,
				climbs: climbs.map((climb) => (climb.id === id ? { ...climb, wished } : climb))
			};
		// A read that began before the change would bring the old list back.
		if (reading) void load();
	}

	/** Whether the page has begun. */
	let started = false;
	afterNavigate(({ type }) => {
		if (started) return;
		started = true;
		if (type === 'popstate' && left) {
			({ place, size, order, find } = left);
			resume = left.view;
		}
		left = null;
		void load();
	});
	beforeNavigate(({ to }) => {
		if (to && to.route.id !== '/climbs')
			left = { view: looking?.view ?? null, place, size, order, find };
	});
	onMount(() => {
		const off = bus.on('AnalysisQueueDrained', () => void load());
		return () => {
			ticket++;
			off();
		};
	});

	/* ---- sheets, each one step for Back ---- */
	const sheet = $derived(page.state.climbsSheet);
	/** The climb that is open. */
	const opened = $derived(climbs.find(({ id }) => id === page.state.climb));
	/** Opens a sheet as a step that the Back button can undo. */
	const step = (state: App.PageState) =>
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the address stays, only the state changes
		void goto('', { shallow: true, state });
	/** Opens a climb. */
	const openClimb = ({ id }: AtlasClimb) => step({ climbsSheet: sheet, climb: id });
	/** Goes one step back. */
	const back = () => history.back();
</script>

<div
	class="climbs-page"
	bind:clientWidth={width}
	bind:clientHeight={height}
	class:short
	style:--map-foot={wide ? '0px' : `${panelHeight}px`}
>
	<h1 class="visually-hidden">{m.climbs}</h1>
	<ClimbsCanvas
		bind:this={map}
		{climbs}
		{areas}
		{ground}
		{tiles}
		{resume}
		{free}
		chosen={opened?.id ?? pointed}
		onmove={() => {
			place = null;
			untouched = false;
		}}
		onrest={(view, of) => (looking = { view, size: of })}
		ontap={openClimb}
	/>
	{#if atlas}
		<PlaceBar
			{places}
			{place}
			{wide}
			{short}
			onsearch={() => step({ climbsSheet: 'all' })}
			onplace={(id) => {
				untouched = false;
				go(id);
			}}
			onmore={areas.length > PLACES ? () => step({ climbsSheet: 'places' }) : null}
		/>
		<div class="zoom" class:wide>
			{#each [[m.zoom_in, 'M12 5v14M5 12h14'], [m.zoom_out, 'M5 12h14']] as [name, d], i (name)}
				<button
					type="button"
					aria-label={name}
					onclick={() => (i ? map?.zoomOut() : map?.zoomIn())}
				>
					<svg
						viewBox="0 0 24 24"
						width="22"
						height="22"
						fill="none"
						stroke="currentColor"
						stroke-width="2.4"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path {d} />
					</svg>
				</button>
			{/each}
		</div>
	{/if}
	<ClimbPanel {title} {line} {wide} bind:size bind:height={panelHeight}>
		{#if error}
			<div class="notice" role="alert">
				<p>{error}</p>
				<button type="button" class="go" onclick={load}>{m.try_again}</button>
			</div>
		{:else if atlas?.catalogError}
			<div class="notice" role="status">
				<p>{m.connect_once_climbs}</p>
				<button type="button" class="go quiet" onclick={load}>{m.try_again}</button>
			</div>
		{/if}
		{#if listed.length > 1}
			<div class="order"><OrderSelect sort={order} onsort={(key) => (order = key)} /></div>
		{/if}
		<ClimbRows
			climbs={listed}
			of={[looking, place, order]}
			label={m.climbs_on_the_map}
			onopen={openClimb}
			onpoint={(climb) => (pointed = climb?.id ?? null)}
		/>
	</ClimbPanel>
</div>

{#if sheet === 'all' && find}
	<AllClimbs
		{climbs}
		bind:find
		onopen={openClimb}
		onclose={() => page.state.climbsSheet && back()}
	/>
{:else if sheet === 'places'}
	<Sheet title={m.places} open inAddress onclose={() => page.state.climbsSheet && back()}>
		<ul class="all-places">
			{#each areas as { id, name, climbs: count } (id)}
				<li>
					<button
						type="button"
						onclick={() => {
							back();
							untouched = false;
							go(id);
						}}
					>
						{name}<span>{formatNumber(count)}</span>
					</button>
				</li>
			{/each}
		</ul>
	</Sheet>
{/if}
{#if opened}
	{#key opened.id}
		<ClimbSheet
			climb={opened}
			onclose={() => page.state.climb && back()}
			onnamed={load}
			onwished={(is) => wished(opened.id, is)}
			{onstart}
		/>
	{/key}
{/if}

<style>
	.climbs-page {
		position: relative;
		flex: 1;
		min-height: 24rem;
		margin-inline: 0;
		overflow: hidden;
		isolation: isolate;
	}
	.short {
		--panel: 17rem;
	}
	@media (max-height: 480px) {
		.climbs-page {
			min-height: 15rem;
		}
	}
	.zoom {
		position: absolute;
		top: 4.75rem;
		right: 0.75rem;
		display: grid;
		border-radius: 22px;
		background: var(--color-surface);
	}
	.zoom.wide {
		top: auto;
		right: 1.25rem;
		bottom: 2.25rem;
	}
	.zoom button {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--color-text);
	}
	.zoom button:focus-visible {
		outline-offset: -4px;
	}
	.notice {
		display: grid;
		gap: 0.75rem;
		padding-block: 0.5rem 1rem;
	}
	.notice p {
		margin: 0;
	}
	/* Room for the focus ring, which the list would cut off. */
	.order {
		padding-block: 6px 0.5rem;
	}
	.all-places {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.all-places button {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
		min-height: 56px;
		padding: 0;
		border: 0;
		border-bottom: 1px solid var(--color-border);
		border-radius: 0;
		background: none;
		color: var(--color-text);
		font-size: 1.0625rem;
		font-weight: 600;
		text-align: start;
	}
	.all-places span {
		color: var(--color-muted);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
</style>
