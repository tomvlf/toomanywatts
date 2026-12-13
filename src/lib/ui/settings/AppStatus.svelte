<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import SettingRow from './SettingRow.svelte';
	import { browserAppProbe, readAppStatus, type AppProbe, type AppStatusRow } from './app-status';

	let { probe }: { probe?: () => AppProbe } = $props();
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
	<p role="status">Reading app state...</p>
{/if}
