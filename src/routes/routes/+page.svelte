<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { locate, outdoor } from '$lib/composition';
	import { getSport, sportId } from '$lib/shared-kernel/sports';
	import type { Route } from '$lib/contexts/outdoor/application/dto';

	let status = $state('--');
	let routes = $state.raw<Route[]>([]);
	let importError = $state('');
	let importing = $state(false);

	/** Request one fix on user action. Checking location neither starts a watch nor saves a track. */
	async function check() {
		status = 'Locating...';
		const result = await locate();
		status = result.ok ? `${result.value.lat}, ${result.value.lng}` : result.error;
	}

	function label(id: string) {
		const sport = getSport(sportId(id));
		return sport.ok ? sport.value.label : id;
	}

	async function load() {
		routes = await (await outdoor()).listRoutes();
	}

	onMount(() => {
		void load();
	});

	/** Import one GPX file or Strava archive the user picked; nothing is stored on failure. */
	async function importFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		importError = '';
		// The codec limit, checked before reading the file into memory.
		if (file.size > 268_435_456) {
			importError = 'That file is larger than 256 MiB. Import a smaller one.';
			return;
		}
		importing = true;
		try {
			const source = file.name.toLowerCase().endsWith('.zip')
				? { zip: new Uint8Array(await file.arrayBuffer()) }
				: { xml: await file.text() };
			const result = await (await outdoor()).importRoute({ id: crypto.randomUUID(), source });
			if (!result.ok) importError = result.error;
			else await goto(resolve('/routes/[id]', { id: result.value.id }));
		} catch (cause) {
			importError = `Cannot read that file: ${String(cause)}`;
		} finally {
			importing = false;
			input.value = '';
		}
	}
</script>

<h1>Routes</h1>
<p>Check your location once. No track will be saved.</p>
<button onclick={check}>Check GPS</button>
<p role="status">{status}</p>

<h2>Import a route</h2>
<p>Import a GPX file or a Strava routes archive. It is parsed here and never leaves this device.</p>
<label>
	Import GPX or ZIP
	<input type="file" accept=".gpx,.zip" onchange={importFile} disabled={importing} />
</label>
{#if importing}<p role="status">Importing...</p>{/if}
{#if importError}<p role="alert">{importError}</p>{/if}

<h2>Your routes</h2>
{#if routes.length}
	<ul>
		{#each routes as route (route.id)}
			<li>
				<a href={resolve('/routes/[id]', { id: route.id })}>
					{route.name ?? 'Unnamed route'}
				</a>
				<span>
					{label(route.sport)} · {route.segments.reduce(
						(count, segment) => count + segment.length,
						0
					)} points
				</span>
			</li>
		{/each}
	</ul>
{:else}
	<p>No routes yet. Import one above, or plan one from a saved track.</p>
{/if}
