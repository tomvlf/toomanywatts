<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import SettingRow from './SettingRow.svelte';
	import { readPermissions, type PermissionProbe, type PermissionRow } from './permissions';

	let { probe }: { probe?: PermissionProbe } = $props();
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
	<h2 id="permissions-heading">Browser permissions</h2>
	<p>
		Settings only reads these. Each one is requested on the screen that needs it, after saying why.
	</p>
	{#if rows}
		{#each rows as row (row.id)}
			<SettingRow label={row.label} value={row.value} detail={row.detail} />
		{/each}
	{:else}
		<p role="status">Reading browser permissions...</p>
	{/if}
</section>
