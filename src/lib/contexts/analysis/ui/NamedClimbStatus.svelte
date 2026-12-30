<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Shows which named-climb catalog this install holds, so two installs can be compared and a
missing catalog is seen instead of silently naming no climb.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { formatNumber } from '$lib/shared-kernel/format';
	import type { Result } from '$lib/shared-kernel/types';
	import type { NamedClimbCatalogStatus } from '../application/dto';
	import SettingRow from '$lib/ui/settings/SettingRow.svelte';

	let {
		/** Reads the catalog's version and size; unavailable offline is an error. */
		status
	}: {
		status: () => Promise<Result<NamedClimbCatalogStatus>>;
	} = $props();

	/** The row as it shows; null while it is read. */
	let row = $state<{ value: string | null; detail: string } | null>(null);

	onMount(() => {
		void (async () => {
			const read = await status();
			row = read.ok
				? {
						value: `${formatNumber(read.value.count)} climbs`,
						detail: `Catalog ${read.value.version} · ${read.value.packs} packs`
					}
				: { value: 'Unavailable', detail: read.error };
		})();
	});
</script>

{#if row}
	<SettingRow label="Named climbs" value={row.value} detail={row.detail} />
{:else}
	<p role="status">Reading named climbs…</p>
{/if}
