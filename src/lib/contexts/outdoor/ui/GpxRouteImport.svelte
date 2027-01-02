<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The field with which the athlete adds a route from a file.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import type { Snippet } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import { messages } from './messages';

	/** The stored route, as this component needs it. */
	type ImportedRoute = Readonly<{ id: string; name: string | null }>;

	/** What the page gives this component. */
	let {
		importRoute,
		onimported,
		face
	}: {
		/** Bound import use case; the page owns composition and the outdoor app. */
		importRoute: (xml: string) => Promise<Result<ImportedRoute>>;
		/** Called after the route is stored, so the page can offer it at once. */
		onimported?: (route: ImportedRoute) => void;
		/** What to press; without it the field shows the browser's own file button. */
		face?: Snippet;
	} = $props();

	/** The active language's words; the layout re-mounts this field on a switch. */
	const m = messages();

	/** The codec's input limit, checked before the file is read into memory. */
	const MAX_BYTES = 268_435_456;

	/** End a codec message with a full stop so the next step reads as its own sentence. */
	const sentence = (text: string) => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

	/** True while a file is being read. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');
	/** The route that was stored last. */
	let stored = $state<ImportedRoute | null>(null);

	/** Read one chosen GPX file and store it as a route; nothing leaves the device. */
	async function pick(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		input.value = '';
		error = '';
		stored = null;
		if (file.size > MAX_BYTES) {
			error = m.file_too_large;
			return;
		}
		busy = true;
		try {
			const result = await importRoute(await file.text());
			if (result.ok) {
				stored = result.value;
				onimported?.(result.value);
			} else error = m.import_failed(sentence(phrase(result.error)));
		} catch (cause) {
			error = m.read_failed(String(cause));
		} finally {
			busy = false;
		}
	}
</script>

<div class="gpx-import">
	<label class={{ face: !!face }}>
		{#if face}{@render face()}{:else}{m.import_gpx_route}{/if}
		<input
			type="file"
			class={{ 'visually-hidden': !!face }}
			accept=".gpx,application/gpx+xml"
			disabled={busy}
			onchange={pick}
		/>
	</label>
	{#if busy}<p role="status">{m.reading_route}</p>{/if}
	{#if stored}<p role="status" class={{ 'visually-hidden': !!face }}>
			{m.saved_route(stored.name)}
		</p>{/if}
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
</div>

<style>
	.gpx-import {
		display: grid;
		gap: 0.25rem;
	}
	.face {
		position: relative;
		display: block;
		cursor: pointer;
	}
	/* The real field is hidden, so what stands for it shows where the focus is. */
	.face:has(input:focus-visible) {
		border-radius: 14px;
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	input[type='file']:not(.visually-hidden) {
		min-height: 3rem;
		font-size: 1rem;
	}
</style>
