<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
"Which road do I ride?" The chosen route fills the picture, with two handles to ride only a part of it.
Below stand Start, the other routes and the way to add a GPX file. Everything stays on this device.
-->
<script module lang="ts">
	import type { Part } from './part';

	/** What the rider chose on this page; Back brings it back. */
	export type Chosen = Readonly<{
		/** The unique name of the route; null shows the first one. */
		id: string | null;
		/** The part to ride; null is the whole route. */
		part: Part | null;
	}>;

	/** The road that Start hands over, in the form the Train page opens on. */
	export type RouteRoad = Readonly<{
		/** It is a stored route. */
		kind: 'route';
		/** The unique name of the route. */
		id: string;
		/** Only this part, in metres from the start. */
		part?: Readonly<{ fromM: number; toM: number }>;
	}>;
</script>

<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount, tick } from 'svelte';
	import { chosenPerson, outdoor } from '$lib/composition';
	import { formatKm, formatKmRange, formatNumber } from '$lib/shared-kernel/format';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { climbedBetween, type RouteSummary } from '../../application/dto';
	import GpxRouteImport from '../GpxRouteImport.svelte';
	import { messages } from '../messages';
	import { landOf } from './land';
	import { LEAST_STEPS, metresAt, movePart, stepsOf } from './part';
	import RouteLand from './RouteLand.svelte';

	/** What the page's address gives this component. */
	let {
		chosen = $bindable(),
		onstart,
		ongoal
	}: {
		/** The chosen route and part. */
		chosen: Chosen;
		/** Opens the Train page on this road. */
		onstart: (road: RouteRoad) => void;
		/** Makes the whole route the goal of a training plan. */
		ongoal: (id: string) => void;
	} = $props();

	/** Man or woman, as chosen on the Athlete page. */
	const who = chosenPerson();
	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();

	/** Every stored route, by name; null while they are read. */
	let routes = $state.raw<readonly RouteSummary[] | null>(null);
	/** What went wrong, in words. */
	let problem = $state('');
	/** The route in the picture. */
	const route = $derived(routes?.find(({ id }) => id === chosen.id) ?? routes?.[0] ?? null);
	/** The routes below it. */
	const others = $derived(routes?.filter((other) => other !== route) ?? []);
	/** What a route without a name is called. */
	const nameOf = (item: RouteSummary) => item.name ?? m.unnamed_route;

	/** The length of the route in steps of the handles. */
	const steps = $derived(route ? stepsOf(route.lengthM) : 0);
	/** Where the two handles stand. */
	const part = $derived(
		chosen.part && chosen.id === route?.id ? chosen.part : { from: 0, to: steps }
	);
	/** Whether the rider took less than the whole route. */
	const cut = $derived(part.from > 0 || part.to < steps);
	/** Where the part starts, in metres. */
	const fromM = $derived(metresAt(part.from, route?.lengthM ?? 0));
	/** Where it ends, in metres. */
	const toM = $derived(metresAt(part.to, route?.lengthM ?? 0));
	/** Metres up on that part; null without heights. */
	const climbed = $derived(route && climbedBetween(route, fromM, toM));

	/** Read the routes again, for example after one was added. */
	async function read() {
		try {
			const listed = await (await outdoor()).listRouteSummaries();
			if (listed.ok) routes = listed.value;
			else problem = listed.error;
		} catch (cause) {
			problem = m.read_routes_failed(String(cause));
		}
	}
	onMount(() => void read());

	/** The heading, which takes the focus when another route comes into the picture. */
	let heading = $state<HTMLElement>();
	/** The part of the page below the picture. */
	let panel = $state<HTMLElement>();
	/** Where the words over the picture end, in pixels. */
	let words = $state(0);
	/** The picture, to measure where the handles stand. */
	let art = $state<HTMLElement>();
	/** The height of the picture, in pixels. */
	let artHeight = $state(0);
	/** The bar with the two handles; null when the route is too short for a part. */
	let bar = $state<HTMLElement>();
	/** The top of the bar inside the picture, in pixels. */
	let barTop = $state(0);
	$effect(() => {
		if (!art) return;
		const element = art;
		// Reads no state it writes: the measured top replaces the last one wholesale.
		const measure = () => {
			barTop = bar ? bar.offsetTop : 0;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	});
	/**
	 * The middle of the road, where the handles slide: the top of their bar plus half its height.
	 * Without handles (a route too short for a part) the road keeps the place they would have.
	 */
	const way = $derived(bar ? barTop + 24 : artHeight - 32);

	/** Put a route in the picture, whole. */
	async function pick(id: string) {
		chosen = { id, part: null };
		await tick();
		panel?.scrollTo({ top: 0 });
		heading?.focus({ preventScroll: true });
	}
	/** Move one handle. */
	function drag(end: 'from' | 'to', input: HTMLInputElement) {
		const next = movePart(part, end, Number(input.value));
		chosen = { id: route!.id, part: next };
		// A handle that ran into the other one stays there, also when nothing changed.
		input.value = String(next[end]);
	}
	/** Hand the road over to the Train page. */
	function start() {
		const { id } = route!;
		onstart({ kind: 'route', id, ...(cut && { part: { fromM, toM } }) });
	}

	/** Store a chosen GPX file; it never leaves the device. */
	const importRoute = async (xml: string) =>
		(await outdoor()).importRoute({ id: crypto.randomUUID(), source: { xml } });
	/** Show the new route at once. */
	async function added({ id }: { id: string }) {
		problem = '';
		await read();
		await pick(id);
	}

	/** Whether the sheet with the name and Remove is open. */
	let more = $state(false);
	/** Whether that sheet asks if the route may go. */
	let asking = $state(false);
	/** The name while the rider types. */
	let name = $state('');
	/** Why the change was refused, in words. */
	let refused = $state('');
	/** Open the sheet for the route in the picture. */
	function openMore() {
		name = route!.name ?? '';
		refused = '';
		asking = false;
		more = true;
	}
	/** Save a change, then show the routes again. */
	async function change(save: (id: string) => Promise<{ ok: boolean; error?: string }>) {
		const { id } = route!;
		try {
			const saved = await save(id);
			if (!saved.ok) return void (refused = saved.error ?? m.save_failed);
			more = false;
			await read();
		} catch (cause) {
			refused = m.save_failed_cause(String(cause));
		}
	}
	/** Give the route another name. */
	const rename = (event: SubmitEvent) => {
		event.preventDefault();
		void change(async (id) => (await outdoor()).renameRoute(id, name));
	};
	/** Take the route away. */
	const remove = () => void change(async (id) => (await outdoor()).removeRoute(id));

	/** The small picture of a route in the list. */
	const small = ({ shape }: RouteSummary) =>
		shape
			? landOf(shape.heights, { width: 56, height: 34, top: 3, foot: 3, side: 0 }).area(
					0,
					shape.heights.length - 1
				)
			: '';
</script>

{#snippet add()}
	<span class="add">
		<svg viewBox="0 0 56 34" aria-hidden="true"><path d="M28 8v18M19 17h18" /></svg>
		<b>{m.add_gpx}</b>
	</span>
{/snippet}
{#snippet addFirst()}<span class="go">{m.add_gpx}</span>{/snippet}

<div class="routes" aria-busy={!routes && !problem}>
	<section class="art" aria-label={m.route_picture} bind:this={art} bind:clientHeight={artHeight}>
		<RouteLand
			shape={route?.shape ?? null}
			from={steps ? part.from / steps : 0}
			to={steps ? part.to / steps : 1}
			top={words}
			{way}
			{who}
		/>
		{#if routes}
			<div class="words" bind:offsetHeight={words}>
				<h1 bind:this={heading} tabindex="-1">{route ? nameOf(route) : m.no_routes}</h1>
				{#if route}
					<p>
						<span>{formatKm(toM - fromM)} <small>km</small></span>
						<span>
							{climbed === null ? '--' : formatNumber(climbed)} <small>{m.metres_up}</small>
						</span>
					</p>
					{#if cut}
						<button
							type="button"
							class="pill"
							aria-label={m.part_ride_whole(formatKmRange(fromM, toM))}
							onclick={() => void pick(route.id)}
						>
							{formatKmRange(fromM, toM)}
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
						</button>
					{/if}
				{/if}
			</div>
		{/if}
		{#if route}
			<button type="button" class="more" aria-label={m.more_for(nameOf(route))} onclick={openMore}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle
						cx="19"
						cy="12"
						r="2"
					/>
				</svg>
			</button>
			{#if route.shape && steps > LEAST_STEPS}
				<div class="cut" bind:this={bar}>
					<!-- At the end of the road both handles lie on each other; the one that can move is on top. -->
					<input
						type="range"
						min="0"
						max={steps}
						value={part.from}
						style:z-index={part.from > steps / 2 ? 1 : 0}
						aria-label={m.part_start}
						aria-valuetext="{formatKm(fromM)} km"
						oninput={({ currentTarget }) => drag('from', currentTarget)}
					/>
					<input
						type="range"
						class="finish"
						min="0"
						max={steps}
						value={part.to}
						aria-label={m.part_finish}
						aria-valuetext="{formatKm(toM)} km"
						oninput={({ currentTarget }) => drag('to', currentTarget)}
					/>
				</div>
			{/if}
		{/if}
	</section>

	<section class="panel" bind:this={panel} aria-label={m.your_routes}>
		{#if problem}<p role="alert">{phrase(problem)}</p>{/if}
		{#if route?.shape}
			<button type="button" class="go" onclick={start}>{m.start}</button>
			<button type="button" class="go quiet wide" onclick={() => ongoal(route.id)}>
				{m.make_goal}
			</button>
		{:else if route}
			<p class="why">{m.no_heights}</p>
		{/if}
		{#if others.length}
			<ul aria-label={m.other_routes}>
				{#each others as other (other.id)}
					<li>
						<button type="button" class="row" onclick={() => void pick(other.id)}>
							<svg viewBox="0 0 56 34" aria-hidden="true"><path d={small(other)} /></svg>
							<b>{nameOf(other)}</b>
							<span>{formatKm(other.lengthM)} km</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if routes}
			<div class={['import', { line: others.length > 0 }]}>
				<GpxRouteImport {importRoute} onimported={added} face={route ? add : addFirst} />
			</div>
		{/if}
	</section>
</div>

{#if route}
	<Sheet title={asking ? m.remove_route_confirm(nameOf(route)) : nameOf(route)} bind:open={more}>
		{#if asking}
			<div class="choices">
				<button type="button" class="go" onclick={remove}>{m.remove}</button>
				<button type="button" class="go quiet" onclick={() => (asking = false)}>{m.keep}</button>
			</div>
		{:else}
			<form onsubmit={rename}>
				<label>{m.name_label} <input bind:value={name} maxlength="120" autocomplete="off" /></label>
				<button class="go">{m.save_name}</button>
			</form>
			<button type="button" class="go quiet wide" onclick={() => (asking = true)}>
				{m.remove}
			</button>
		{/if}
		{#if refused}<p role="alert">{phrase(refused)}</p>{/if}
	</Sheet>
{/if}

<style>
	.routes {
		display: grid;
		flex: 1;
		grid-template-rows: minmax(min-content, 1.15fr) minmax(13rem, 1fr);
		min-height: 0;
		margin-inline: 0;
		overflow-y: auto;
		font-variant-numeric: tabular-nums;
	}
	.art {
		position: relative;
		background: var(--poster-route-sky);
		color: var(--poster-route-ink);
		/* Room for the hills and the handles under the words, also with large text. */
		padding-bottom: 9rem;
	}
	.words {
		position: relative;
		box-sizing: border-box;
		padding: 1rem 1.25rem 0;
		pointer-events: none;
	}
	h1 {
		max-width: none;
		margin: 0;
		padding-right: 3.4rem;
		color: inherit;
		font-size: 2.1rem;
		font-weight: 780;
		letter-spacing: -0.035em;
		line-height: 1;
		overflow-wrap: anywhere;
	}
	/* It takes the focus after a choice, for screen readers; it is no control. */
	h1:focus-visible {
		outline: none;
	}
	.words p {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.1rem;
		margin: 0.5rem 0 0;
		font-size: 1.5rem;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	small {
		font-size: 0.9rem;
		letter-spacing: 0;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		margin-top: 0.45rem;
		padding: 0 1rem;
		background: var(--poster-ink);
		color: var(--poster-paper);
		font-size: 1rem;
		font-weight: 600;
		pointer-events: auto;
	}
	.pill svg {
		width: 1.1rem;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
	}
	.more {
		position: absolute;
		top: 0.75rem;
		right: 1rem;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
		background: var(--poster-paper);
		color: var(--poster-ink);
	}
	.more svg {
		width: 24px;
		fill: currentColor;
	}

	/* Two sliders on one line; only their knobs take the finger. */
	.cut {
		position: absolute;
		inset: auto 1.25rem 0.5rem;
		height: 48px;
		isolation: isolate;
	}
	.cut input {
		position: absolute;
		inset: 0;
		width: calc(100% + 44px);
		max-width: none;
		height: 48px;
		margin: 0 -22px;
		padding: 0;
		border: 0;
		outline: none;
		appearance: none;
		background: none;
		pointer-events: none;
		touch-action: pan-y;
	}
	.cut input::-webkit-slider-thumb {
		box-sizing: border-box;
		width: 44px;
		height: 44px;
		border: 13px solid var(--poster-paper);
		border-radius: 50%;
		appearance: none;
		background: var(--poster-ink);
		box-shadow: 0 2px 8px var(--color-shadow);
		cursor: grab;
		pointer-events: auto;
	}
	.cut input::-moz-range-thumb {
		box-sizing: border-box;
		width: 44px;
		height: 44px;
		border: 13px solid var(--poster-paper);
		border-radius: 50%;
		background: var(--poster-ink);
		cursor: grab;
		pointer-events: auto;
	}
	.cut .finish::-webkit-slider-thumb {
		background: var(--poster-route-flag);
	}
	.cut .finish::-moz-range-thumb {
		background: var(--poster-route-flag);
	}
	.cut input:focus-visible {
		z-index: 2 !important;
	}
	.cut input:focus-visible::-webkit-slider-thumb {
		outline: 3px solid var(--poster-ink);
		outline-offset: 2px;
	}
	.cut input:focus-visible::-moz-range-thumb {
		outline: 3px solid var(--poster-ink);
		outline-offset: 2px;
	}

	.panel {
		padding: 1rem 1.25rem 1.5rem;
		overflow-y: auto;
		background: var(--color-surface);
	}
	.panel > .go,
	form .go,
	.choices .go,
	.wide {
		width: 100%;
	}
	.panel p {
		margin: 0;
	}
	.why {
		font-weight: 600;
	}
	ul {
		margin: 0.75rem 0 0;
		padding: 0;
		list-style: none;
	}
	li + li,
	.line {
		border-top: 1px solid var(--color-border-soft);
	}
	.row,
	.add {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		min-height: 60px;
		padding: 0;
		border-radius: 0;
		background: none;
		color: var(--color-text);
		font-size: 1.0625rem;
		text-align: start;
	}
	.row svg,
	.add svg {
		flex: none;
		width: 56px;
		height: 34px;
		fill: var(--color-muted);
	}
	.add path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
	}
	b {
		flex: 1;
		min-width: 0;
		font-weight: 650;
		overflow-wrap: anywhere;
	}
	.row span {
		color: var(--color-muted);
		font-weight: 500;
		white-space: nowrap;
	}
	.import .go {
		width: 100%;
	}
	form {
		display: grid;
		gap: 0.75rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
	}
	.wide {
		margin-top: 0.6rem;
	}
	.choices {
		display: grid;
		gap: 0.6rem;
	}

	@media (max-height: 700px) {
		h1 {
			font-size: 1.75rem;
		}
		.words p {
			font-size: 1.25rem;
		}
	}
	/* Beside each other where there is room: a wide screen, or a phone on its side. */
	@media (min-width: 900px), (min-width: 600px) and (max-height: 500px) {
		.routes {
			grid-template: minmax(min-content, 1fr) / minmax(0, 1fr) minmax(16rem, 40%);
		}
	}
	@media (min-width: 900px) {
		.routes {
			grid-template-columns: minmax(0, 1fr) 26rem;
		}
		.panel {
			padding: 2rem 1.75rem;
		}
	}
	@media (min-width: 900px) and (min-height: 501px) {
		.words {
			padding: 2.5rem 2rem 0;
		}
		h1 {
			font-size: 4rem;
		}
		.words p {
			margin-top: 1rem;
			font-size: 2.6rem;
		}
		small {
			font-size: 1.25rem;
		}
		.more {
			top: 1.5rem;
			right: 1.5rem;
		}
		.cut {
			inset: auto 2.5rem 1.25rem;
		}
	}
</style>
