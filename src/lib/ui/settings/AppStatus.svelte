<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Shows whether the app is installed, works offline and is up to date.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { messages } from '$lib/ui/messages';
	import SettingRow from './SettingRow.svelte';
	import { browserAppProbe, readAppStatus, type AppProbe, type AppStatusRow } from './app-status';

	/** How to ask the browser; tests give their own. */
	let { probe }: { probe?: () => AppProbe } = $props();
	/** The active language's words; the layout re-mounts the panel on a switch. */
	const m = messages();
	/** The rows; null while they are being read. */
	let rows = $state<AppStatusRow[] | null>(null);

	/** Read again on return to the tab: an update may have arrived while it was hidden. */
	async function refresh() {
		rows = await readAppStatus((probe ?? browserAppProbe)());
	}
	onMount(() => {
		void refresh();
	});
</script>

<svelte:document
	onvisibilitychange={() => {
		if (document.visibilityState === 'visible') void refresh();
	}}
/>

{#if rows}
	<div>
		{#each rows as row (row.id)}
			<SettingRow label={row.label} value={row.value} detail={row.detail} />
		{/each}
	</div>
{:else}
	<p role="status">{m.app_status_reading}</p>
{/if}
