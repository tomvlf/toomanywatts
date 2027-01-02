<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The athlete's routes as a short list to choose one from, with a way to add a GPX file. A route without
heights is left out: nobody can tell how long it takes.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount } from 'svelte';
	import { outdoor } from '$lib/composition';
	import { formatKm } from '$lib/shared-kernel/format';
	import type { RouteSummary } from '../../application/dto';
	import GpxRouteImport from '../GpxRouteImport.svelte';
	import { messages } from '../messages';
	import { landOf } from './land';

	/** What the page gives this component. */
	let {
		chosen = null,
		disabled = false,
		onpick
	}: {
		/** The unique name of the route that is chosen now. */
		chosen?: string | null;
		/** Whether the rows are off, for example while a choice is worked out. */
		disabled?: boolean;
		/** Called with the unique name of the chosen route. */
		onpick: (id: string) => void;
	} = $props();

	/** The active language's words; the layout re-mounts this picker on a switch. */
	const m = messages();

	/** The routes with heights, by name; null while they are read. */
	let routes = $state.raw<readonly RouteSummary[] | null>(null);
	/** What went wrong, in words. */
	let problem = $state('');

	/** Read the routes. */
	async function read() {
		try {
			const listed = await (await outdoor()).listRouteSummaries();
			if (listed.ok) routes = listed.value.filter(({ shape }) => shape);
			else problem = listed.error;
		} catch (cause) {
			problem = m.read_routes_failed(String(cause));
		}
	}
	onMount(() => void read());

	/** Store a chosen GPX file; it never leaves the device. */
	const importRoute = async (xml: string) =>
		(await outdoor()).importRoute({ id: crypto.randomUUID(), source: { xml } });
	/** A new route is chosen at once; without heights the list says so by leaving it out. */
	async function added({ id }: { id: string }) {
		problem = '';
		await read();
		if (routes?.some((route) => route.id === id)) onpick(id);
		else problem ||= m.no_heights;
	}

	/** The small picture of a route. */
	const picture = ({ shape }: RouteSummary) =>
		landOf(shape!.heights, { width: 56, height: 34, top: 3, foot: 3, side: 0 }).area(
			0,
			shape!.heights.length - 1
		);
</script>

{#snippet add()}
	<span class="row">
		<svg class="plus" viewBox="0 0 56 34" aria-hidden="true"><path d="M28 8v18M19 17h18" /></svg>
		<b>{m.add_gpx}</b>
	</span>
{/snippet}

<div class="picker" aria-busy={!routes && !problem}>
	{#if problem}<p role="alert">{phrase(problem)}</p>{/if}
	{#if routes?.length}
		<ul aria-label={m.your_routes}>
			{#each routes as route (route.id)}
				<li>
					<button
						type="button"
						class="row"
						aria-pressed={route.id === chosen}
						{disabled}
						onclick={() => onpick(route.id)}
					>
						<svg viewBox="0 0 56 34" aria-hidden="true"><path d={picture(route)} /></svg>
						<b>{route.name ?? m.unnamed_route}</b>
						<span>{formatKm(route.lengthM)} km</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if routes}<GpxRouteImport {importRoute} onimported={added} face={add} />{/if}
</div>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		border-bottom: 1px solid var(--color-border);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		min-height: 60px;
		padding: 0;
		border: 0;
		border-radius: 0;
		background: none;
		color: var(--color-text);
		font-size: 1.0625rem;
		text-align: start;
	}
	svg {
		flex: none;
		width: 56px;
		fill: var(--color-muted);
	}
	.plus {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
	}
	b {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.row span {
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	p {
		margin: 0 0 0.75rem;
	}
</style>
