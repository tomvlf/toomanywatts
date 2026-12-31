<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Shows whether the browser allows Bluetooth and location.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { messages } from '$lib/ui/messages';
	import SettingRow from './SettingRow.svelte';
	import { readPermissions, type PermissionProbe, type PermissionRow } from './permissions';

	/** How to ask the browser; tests give their own. */
	let { probe }: { probe?: PermissionProbe } = $props();
	/** The active language's words; the layout re-mounts the panel on a switch. */
	const m = messages();
	/** The rows; null while they are being read. */
	let rows = $state<PermissionRow[] | null>(null);

	/** Read again on return to the tab, since a change in site settings happens elsewhere. */
	async function refresh() {
		rows = await readPermissions(probe ?? (navigator as unknown as PermissionProbe));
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

<section aria-labelledby="permissions-heading">
	<h2 id="permissions-heading">{m.permissions_title}</h2>
	{#if rows}
		{#each rows as row (row.id)}
			<SettingRow label={row.label} value={row.value} detail={row.detail} />
		{/each}
	{:else}
		<p role="status">{m.permissions_reading}</p>
	{/if}
</section>
