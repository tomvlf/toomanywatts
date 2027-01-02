<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import BackButton from '$lib/ui/BackButton.svelte';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import type { Land, RangeSummary, TimeSpan } from '../../application/queries/activity-streams';
	import type { PlaneFrame, RoutePlane } from '../../application/queries/route-spans';
	import RouteMap from './RouteMap.svelte';
	import SheetChart from './SheetChart.svelte';
	import SheetEfforts from './SheetEfforts.svelte';
	import SheetNumbers from './SheetNumbers.svelte';
	import SheetReadout from './SheetReadout.svelte';
	import SheetRowList from './SheetRowList.svelte';
	import SheetZones from './SheetZones.svelte';
	import type { Lane, Pad } from './sheet-chart';
	import { SheetFocus, type Pickable } from './sheet-focus.svelte';
	import { channelName, show, text, type PaceOver, type SheetChannel } from './sheet-format';
	import { colorKey, type MapName, type RouteColor } from './sheet-map';
	import type { EffortRow, NamedNumber, NumberGroup, ZoneBar } from './sheet-numbers';
	import { averageOf, type SheetRows } from './sheet-rows';
	import { bucketAt, covered, has, mainChannel, placeOf, type SheetSeries } from './sheet-series';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * The activity as a map with a sheet over it (DESIGN.md "Map and sheet"): the route fills the
	 * page, the numbers slide over it, and one line below reads what the pointer or the selection
	 * is on. Without a route the workout's own skyline takes the map's place.
	 */
	let {
		title,
		when,
		older,
		newer,
		headline,
		activity,
		pace,
		series,
		plane,
		frame,
		land,
		tiles = null,
		names,
		whole,
		rows,
		zones,
		zoneOf,
		efforts,
		groups,
		summarize,
		nothing,
		notices,
		belongs,
		rating,
		links,
		onstart,
		ondelete,
		climbHref
	}: {
		/** The name of the activity. */
		title: string;
		/** The day and time, in words. */
		when: string;
		/** The activity before this one; null when there is none. */
		older: Readonly<{ href: string; label: string }> | null;
		/** The activity after this one; null when there is none. */
		newer: Readonly<{ href: string; label: string }> | null;
		/** The main numbers under the title. */
		headline: readonly NamedNumber[];
		/** "ride", "run": what "Whole ..." means; null for a sport without a word of its own. */
		activity: string | null;
		/** The metres this sport writes its pace over; false when it shows its speed. */
		pace: PaceOver;
		/** Null while the samples load and for an activity without any. */
		series: SheetSeries | null;
		/** The route as a flat drawing; null without a route. */
		plane: RoutePlane | null;
		/** Where the plane lies on the Web Mercator world square; null without a route. */
		frame: PlaneFrame | null;
		/** The land around the route; null when there is none. */
		land: Land | null;
		/** The opt-in tile layer, or null for the offline land. */
		tiles?: TileLayerDto | null;
		/** The names of the climbs on the map. */
		names: readonly MapName[];
		/** Averages of the whole activity; elevation holds the metres climbed. */
		whole: Readonly<Record<SheetChannel, number | null>>;
		/** The climbs, intervals or kilometres; null while they are read. */
		rows: SheetRows | null;
		/** The time in each zone. */
		zones: readonly ZoneBar[];
		/** Zone (1 to 7) of a reading of the skyline's channel; null without thresholds. */
		zoneOf: ((value: number) => number) | null;
		/** The best efforts. */
		efforts: readonly EffortRow[];
		/** All numbers, in groups. */
		groups: readonly NumberGroup[];
		/** Works out the averages of a chosen part. */
		summarize: (span: TimeSpan) => Promise<Result<RangeSummary>>;
		/** Why there is nothing to draw, once that is known. */
		nothing: string | null;
		/** The pages this activity belongs to: its planned workout and its week. */
		belongs: Snippet;
		/** Messages for the reader. */
		notices: Snippet;
		/** The question how it felt. */
		rating: Snippet;
		/** The buttons that open more. */
		links: Snippet;
		/** Does the same workout or road again; null when there is nothing to repeat. */
		onstart: (() => unknown) | null;
		/** Ask before deleting this activity. */
		ondelete: (() => unknown) | null;
		/** The address of a climb's page. */
		climbHref: (climbId: string) => string;
	} = $props();

	/** From this width the sheet stands beside the route instead of over it. */
	const WIDE = 900;
	/** The height of the sheet when it is low, in pixels. */
	const PEEK = 330;

	/** The width of the page, in pixels. */
	let width = $state(0);
	/** The height of the page, in pixels. */
	let height = $state(0);
	/** Whether the sheet stands beside the map. */
	const wide = $derived(width >= WIDE);
	/** What the reader looks at: a moment or a part. */
	const focus = new SheetFocus(() => series?.duration ?? 0);

	/** The most important measurement. */
	const main = $derived<SheetChannel>(series ? mainChannel(series) : 'power');
	/** The colors the route can have. */
	const colors = $derived.by(() => {
		if (!series || !plane) return [];
		const labels: [RouteColor, string][] = [
			['grade', m.gradient],
			['power', m.stat_power],
			['hr', m.stat_heart_rate_short],
			['speed', pace ? m.stat_pace : m.stat_speed]
		];
		return labels.filter(([color]) => series[color].some((value) => value !== null));
	});
	/** The color the reader chose; null until then. */
	let chosen = $state<RouteColor | null>(null);
	/** Hills colour a ride, pace a run; the rest is one tap away. */
	const color = $derived<RouteColor>(
		chosen ??
			(colors.find(([name]) => name === (pace ? 'speed' : 'grade')) ?? colors[0])?.[0] ??
			'speed'
	);

	/** The skyline's channel when there is no route. */
	const skyline = $derived<SheetChannel>(
		series && !has(series, 'power') && has(series, 'hr') ? 'hr' : main
	);
	/** What the chart under the map shows. */
	const lane = $derived.by((): Lane => {
		if (!series) return { channel: 'elevation', kind: 'area' };
		if (has(series, 'elevation')) return { channel: 'elevation', kind: 'area' };
		if (plane) return { channel: main, kind: 'area' };
		const other = (['hr', 'cadence', 'speed'] as const).find(
			(channel) => channel !== skyline && has(series, channel)
		);
		return { channel: other ?? skyline, kind: 'line' };
	});
	/** The parts that a click on the chart can choose. */
	const picks = $derived<readonly Pickable[]>(rows?.rows ?? []);

	/* The selected span's averages come from the worker; only the newest request matters. */
	let summary = $state.raw<RangeSummary | null>(null);
	/** What went wrong, in words. */
	let problem = $state('');
	/** True while the averages are being worked out. */
	let asking = false;
	/** The newest part that still waits for its averages. */
	let waiting: TimeSpan | null = null;
	/** Asks for the averages of a part, one question at a time. */
	async function ask(span: TimeSpan) {
		if (asking) {
			waiting = span;
			return;
		}
		asking = true;
		const result = await summarize(span);
		asking = false;
		if (focus.range) {
			summary = result.ok ? result.value : null;
			problem = result.ok ? '' : result.error;
		}
		const next = waiting;
		waiting = null;
		if (next && focus.range) void ask(next);
	}
	$effect(() => {
		if (focus.range) return void ask(focus.range);
		summary = null;
		problem = '';
	});

	/** What the numbers are about: a moment, a part or the whole activity. */
	const scope = $derived.by(() => {
		if (!series) return '';
		/** The place of a moment, in words. */
		const at = (second: number) => placeOf(series, second);
		if (focus.mark !== null) return m.scope_from(at(focus.mark));
		if (focus.cursor !== null)
			return series.route
				? `${at(focus.cursor)}, ${formatClock(focus.cursor)}`
				: formatClock(focus.cursor);
		if (focus.range)
			return focus.picked?.name ?? m.between(at(focus.range.from), at(focus.range.to));
		return m.whole_activity(activity);
	});
	/** The numbers above the chart. */
	const readout = $derived.by(() => {
		if (!series) return [];
		const channels = new Set<SheetChannel>([main, 'hr', plane ? 'elevation' : 'cadence']);
		const moment = focus.cursor === null ? null : bucketAt(series, focus.cursor);
		const span = focus.range && covered(series, focus.range);
		return [...channels]
			.filter((channel) => has(series, channel))
			.map((channel) => {
				const value =
					moment !== null
						? series[channel][moment]
						: !span
							? whole[channel]
							: channel === 'elevation'
								? span.climbed
								: averageOf(channel, summary, span.metres);
				return {
					channel,
					name:
						channel === 'elevation' && moment === null
							? m.stat_climbing
							: channelName(channel, pace),
					shown: show(channel, value, pace)
				};
			});
	});
	/** The same numbers as one sentence, for people who hear the page. */
	const spoken = $derived(
		`${scope}: ${readout.map(({ name, shown }) => `${name} ${text(shown)}`).join(', ')}`
	);

	/* The sheet on a phone: three heights. Tap the handle to step, or drag it. */
	let sheet = $state<HTMLElement>();
	/** At which of the three heights the sheet rests. */
	let stop = $state(0);
	/** Height under the finger; null while the sheet rests at one of its stops. */
	let pulled = $state<number | null>(null);
	/** Where a pull on the sheet began; null when there is none. */
	let pull: { y: number; height: number; moved: boolean } | null = null;
	/** The three heights of the sheet, in pixels. */
	const stops = $derived([
		Math.min(PEEK, Math.round(height * 0.55)),
		Math.round(height * 0.62),
		height - 12
	]);
	/** The map makes room for the height the sheet rests at, not for every step of a drag. */
	const settled = $derived(stops[stop]);
	/** The height of the sheet now, in pixels. */
	const shownHeight = $derived(pulled ?? settled);

	/** Begins a pull on the sheet. */
	function grab(event: PointerEvent) {
		pull = { y: event.clientY, height: sheet!.clientHeight, moved: false };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}
	/** Lets the sheet follow the finger. */
	function drag(event: PointerEvent) {
		if (!pull) return;
		const by = pull.y - event.clientY;
		if (Math.abs(by) > 4) pull.moved = true;
		if (pull.moved) pulled = Math.min(height - 12, Math.max(200, pull.height + by));
	}
	/** Lets the sheet rest at the nearest height. */
	function drop() {
		if (pulled === null) return;
		const gaps = stops.map((height) => Math.abs(height - pulled!));
		stop = gaps.indexOf(Math.min(...gaps));
		pulled = null;
	}
	/** Goes to the next height after a tap. */
	function step() {
		// A drag ends in a click too; only a tap or a key press steps.
		if (!pull?.moved) stop = (stop + 1) % stops.length;
		pull = null;
	}

	/** The room to keep free around the route. */
	const mapPad = $derived<Pad>(
		wide
			? { l: 470, r: 60, t: 60, b: 230 }
			: { l: 34, r: 34, t: 116, b: Math.min(settled, stops[1]) + 24 }
	);
	/** The room to keep free around the skyline. */
	const stagePad = $derived<Pad>(
		wide ? { l: 470, r: 40, t: 90, b: 0 } : { l: 0, r: 0, t: 30, b: stops[0] }
	);

	/** Lets go of the chosen part with the Escape key. */
	function escape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
		focus.clear();
	}
</script>

<svelte:window onkeydown={escape} />

{#snippet strip(series: SheetSeries)}
	<div class="strip">
		<SheetReadout
			{scope}
			values={readout}
			onclear={focus.range || focus.mark !== null ? () => focus.clear() : null}
		/>
		{#if problem}<p role="alert">{phrase(m.couldnt_summarize(problem))}</p>{/if}
		<SheetChart
			{series}
			{lane}
			{picks}
			{focus}
			height={wide ? 118 : 84}
			label={m.slide_along(channelName(lane.channel, pace), activity ?? m.activity.toLowerCase())}
			valueText={spoken}
		/>
	</div>
{/snippet}

{#snippet neighbour(link: { href: string; label: string } | null, rel: 'prev' | 'next')}
	{const word = $derived(rel === 'prev' ? m.older : m.newer)}
	{const icon = $derived(rel === 'prev' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7')}
	{#if link}
		<!-- eslint-disable svelte/no-navigation-without-resolve (resolved by the page) -->
		<a
			href={link.href}
			{rel}
			data-sveltekit-replacestate
			aria-label={`${word}: ${link.label}`}
			title={link.label}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{:else}
		<button
			type="button"
			disabled
			aria-label={rel === 'prev' ? m.no_older_activity : m.no_newer_activity}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
		</button>
	{/if}
{/snippet}

<div class={['page', { wide }]} bind:clientWidth={width} bind:clientHeight={height}>
	<div class={['stage', { flat: !plane && (series || nothing) }]}>
		{#if series && plane && frame}
			<RouteMap
				{series}
				{plane}
				{frame}
				{land}
				{tiles}
				{color}
				{names}
				{focus}
				pad={mapPad}
				corner={wide ? { width: 400, height: 116 } : { width: 0, height: 0 }}
				label={m.map_of(title)}
			/>
		{:else if series}
			<SheetChart
				{series}
				lane={{
					channel: skyline,
					kind: 'zones',
					target: skyline === 'power',
					raised: pace !== false && pace < 1000
				}}
				{picks}
				{focus}
				{zoneOf}
				axis={false}
				pad={stagePad}
				height={wide ? height - 206 : height}
				label={m.slide_through(channelName(skyline, pace), activity ?? m.activity.toLowerCase())}
				valueText={spoken}
			/>
		{:else if nothing}
			<p class="nothing">{nothing}</p>
		{/if}
	</div>
	<div class="back"><BackButton href={resolve('/activities')} /></div>
	{#if colors.length}
		<div class="color" role="group" aria-label={m.color_route_by}>
			{#each colors as [name, label] (name)}
				<button type="button" aria-pressed={color === name} onclick={() => (chosen = name)}>
					{label}
				</button>
			{/each}
		</div>
		<div class="key">
			{#each colorKey(color) as [label, token] (token)}
				<span><i style:background={`var(${token})`}></i>{label}</span>
			{/each}
		</div>
	{/if}
	<div
		class={['sheet', { dragging: pulled !== null }]}
		bind:this={sheet}
		style:--height={`${shownHeight}px`}
	>
		{#if !wide}
			<button
				type="button"
				class="grab"
				aria-label={m.resize_sheet}
				onpointerdown={grab}
				onpointermove={drag}
				onpointerup={drop}
				onpointercancel={drop}
				onclick={step}
			></button>
			{#if series}{@render strip(series)}{/if}
		{/if}
		<div class="scroll">
			<div class="top">
				<div>
					<h1>{title}</h1>
					<p class="when">{when}</p>
				</div>
				<nav class="walk" aria-label={m.other_activities}>
					{@render neighbour(older, 'prev')}
					{@render neighbour(newer, 'next')}
				</nav>
			</div>
			<dl class="headline" aria-label={m.activity_summary}>
				{#each headline as [name, value] (name)}
					<div>
						<dt>{name}</dt>
						<dd>{value}</dd>
					</div>
				{/each}
			</dl>
			{#if onstart || ondelete}
				<div class="actions">
					{#if onstart}<button type="button" class="go start" onclick={onstart}>
							{m.start}
						</button>{/if}
					{#if ondelete}
						<button
							type="button"
							class="go quiet delete"
							aria-label={m.delete_activity}
							onclick={ondelete}
						>
							{m.delete}
						</button>
					{/if}
				</div>
			{/if}
			{@render belongs()}
			{@render notices()}
			{@render rating()}
			{#if rows?.rows.length}
				<SheetRowList
					list={rows}
					channel={main}
					channelLabel={channelName(main, pace)}
					{pace}
					{focus}
					{climbHref}
				/>
			{/if}
			{#if zones.length}<SheetZones {zones} />{/if}
			{#if efforts.length}<SheetEfforts {efforts} {focus} />{/if}
			<SheetNumbers {groups} />
			<div class="links">{@render links()}</div>
		</div>
	</div>
	{#if wide && series}{@render strip(series)}{/if}
</div>

<style>
	.page {
		position: relative;
		flex: 1;
		min-height: 0;
		margin: 0;
		overflow: hidden;
		isolation: isolate;
		container: sheet-page / inline-size;
		background: var(--color-sheet-land-1);
		color: var(--color-text);
		line-height: 1.5;
		font-variant-numeric: tabular-nums;
		-webkit-font-smoothing: antialiased;
	}
	.page :global(:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
		border-radius: 6px;
	}
	.page :global(h2) {
		margin: 1.6rem 0 0.4rem;
		font-size: 1.1rem;
		font-weight: 700;
		letter-spacing: normal;
	}
	.stage {
		position: absolute;
		inset: 0;
	}
	.flat {
		background: var(--color-bg);
	}
	.nothing {
		position: absolute;
		inset: 30% 0 auto;
		margin: 0;
		max-width: none;
		color: var(--color-muted);
		text-align: center;
	}
	.wide .nothing {
		left: 450px;
	}
	.sheet {
		position: absolute;
		z-index: 3;
		inset: auto 0 0;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		height: var(--height);
		padding-top: 10px;
		border-radius: 20px 20px 0 0;
		background: var(--color-surface);
		box-shadow: 0 6px 32px var(--color-sheet-shadow);
	}
	.wide .sheet {
		inset: 20px auto 20px 20px;
		width: 410px;
		height: auto;
		padding-top: 1.25rem;
		border-radius: 18px;
	}
	@media (prefers-reduced-motion: no-preference) {
		.sheet:not(.dragging) {
			transition: height 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
		}
		.page :global(button) {
			transition:
				background-color 0.15s,
				color 0.15s;
		}
	}
	.grab {
		flex: none;
		display: block;
		width: 100%;
		height: 32px;
		padding: 0;
		border: 0;
		background: none;
		cursor: grab;
		touch-action: none;
	}
	.grab::before {
		content: '';
		display: block;
		width: 40px;
		height: 5px;
		margin: 0 auto;
		border-radius: 3px;
		background: var(--color-control-border);
	}
	.grab:focus-visible {
		outline-offset: -3px;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		padding: 0 1.25rem 1.5rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: start;
	}
	h1 {
		margin: 0;
		font-size: 1.7rem;
		font-weight: 700;
		line-height: 1.1;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	.when {
		margin: 0.2rem 0 0;
		color: var(--color-muted);
		font-size: 15px;
	}
	.walk {
		display: flex;
		flex: none;
		gap: 0.25rem;
	}
	.walk :is(a, button) {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: inherit;
	}
	.walk a:hover {
		background: var(--color-surface-sunken);
	}
	.walk button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.walk svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.headline {
		display: flex;
		/* A second line rather than a number cut off at the edge. */
		flex-wrap: wrap;
		gap: 0.35rem 1.25rem;
		/* Tight, so Start below still shows when the sheet is half open on a phone. */
		margin: 0.5rem 0 0.7rem;
	}
	.headline div {
		display: flex;
		flex-direction: column-reverse;
		flex: none;
	}
	.headline dd {
		margin: 0;
		font-size: 1.45rem;
		font-weight: 700;
		line-height: 1.1;
		letter-spacing: -0.02em;
		white-space: nowrap;
	}
	/* Five numbers on one line of a phone. */
	@container sheet-page (max-width: 560px) {
		.headline {
			column-gap: 0.55rem;
			justify-content: space-between;
		}
		.headline dd {
			font-size: min(1.1875rem, 4.6cqw);
		}
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}
	.actions .go {
		min-height: 44px;
		padding-inline: 1.25rem;
	}
	.delete {
		color: var(--color-danger);
	}
	.headline dt {
		color: var(--color-muted);
		font-size: 13px;
		white-space: nowrap;
	}
	.strip {
		flex: none;
		padding: 0.35rem 1.25rem 0;
		background: var(--color-surface);
	}
	.wide > .strip {
		position: absolute;
		inset: auto 20px 20px 450px;
		padding: 0.5rem 1.25rem 0.25rem;
		border-radius: 18px;
		box-shadow: 0 6px 32px var(--color-sheet-shadow);
	}
	.strip p {
		margin: 0 0 0.35rem;
	}
	.back {
		position: absolute;
		z-index: 2;
		left: 10px;
		top: 14px;
	}
	.wide .back {
		left: 450px;
		top: 22px;
	}
	.color {
		position: absolute;
		z-index: 2;
		left: 62px;
		top: 10px;
		display: flex;
		padding: 4px;
		border-radius: 99px;
		background: var(--color-surface);
		box-shadow: 0 2px 12px var(--color-sheet-shadow);
	}
	.color button {
		min-height: 44px;
		padding: 0 0.5rem;
		border: 0;
		border-radius: 99px;
		background: none;
		color: inherit;
		font: inherit;
		font-size: 14px;
		font-weight: 600;
		white-space: nowrap;
	}
	.color button[aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.wide .color {
		left: auto;
		right: 20px;
		top: 20px;
	}
	.wide .color button {
		min-height: 40px;
		padding: 0 0.9rem;
		font-size: 15px;
	}
	.key {
		position: absolute;
		z-index: 2;
		left: 12px;
		top: 68px;
		display: flex;
		flex-wrap: wrap;
		box-sizing: border-box;
		max-width: calc(100% - 24px);
		gap: 0 0.6rem;
		padding: 0.3rem 0.7rem;
		border-radius: 16px;
		background: var(--color-sheet-veil);
		font-size: 13px;
		font-weight: 500;
	}
	.wide .key {
		left: auto;
		right: 24px;
		top: 80px;
		gap: 0 0.9rem;
		padding: 0.35rem 0.9rem;
		font-size: 14px;
	}
	.key span {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		white-space: nowrap;
	}
	.key i {
		width: 14px;
		height: 5px;
		border-radius: 3px;
	}
	/* The narrowest phones: the key stays on one line, clear of the route. */
	@container sheet-page (max-width: 345px) {
		.color button {
			padding: 0 0.3rem;
			font-size: 13px;
		}
		.key {
			gap: 0 0.35rem;
			padding: 0.3rem 0.5rem;
			font-size: 12px;
		}
		.key span {
			gap: 0.25rem;
		}
		.key i {
			width: 10px;
		}
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 1.5rem;
	}
	.links :global(:is(a, button).pill) {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 1rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: inherit;
		font: inherit;
		font-weight: 500;
		text-decoration: none;
	}
	.links :global(:is(a, button).pill:hover) {
		background: var(--color-border);
	}
</style>
