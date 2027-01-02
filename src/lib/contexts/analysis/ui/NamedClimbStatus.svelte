<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Shows which named-climb catalog this install holds, so two installs can be compared and a
missing catalog is seen instead of silently naming no climb.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import type { NamedClimbCatalogStatus } from '../application/dto';
	import SettingRow from '$lib/ui/settings/SettingRow.svelte';
	import { messages } from './messages';

	/** The page's words. */
	const m = messages();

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
						value: m.climbs_count(read.value.count),
						detail: m.catalog_detail(String(read.value.version), String(read.value.packs))
					}
				: { value: m.unavailable, detail: phrase(read.error) };
		})();
	});
</script>

{#if row}
	<SettingRow label={m.named_climbs} value={row.value} detail={row.detail} />
{:else}
	<p role="status">{m.reading_named_climbs}</p>
{/if}
