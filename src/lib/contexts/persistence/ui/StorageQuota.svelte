<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { StorageQuota } from '../application/dto';
	import type { GetStorageQuota } from '../application/use-cases/GetStorageQuota';

	let { getQuota }: { getQuota: ReturnType<typeof GetStorageQuota> } = $props();
	let quota = $state<StorageQuota>();
	// A passive read and an explicit persistence request have different progress messages.
	let pending = $state<'read' | 'request' | null>('read');
	let denied = $state(false);
	let error = $state('');

	const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
	/** Format the estimate in decimal units while distinguishing unknown usage from zero bytes. */
	function bytes(value: number | null) {
		if (value === null) return '--';
		const units = ['B', 'kB', 'MB', 'GB', 'TB'];
		let unit = 0;
		while (value >= 1000 && unit < units.length - 1) {
			value /= 1000;
			unit++;
		}
		return `${number.format(value)} ${units[unit]}`;
	}

	/**
	 * Inspect storage passively on mount. Only the button requests protection,
	 * so a false status counts as a denial only after that explicit request.
	 */
	async function refresh(request = false) {
		pending = request ? 'request' : 'read';
		error = '';
		denied = false;
		const result = await getQuota(request);
		if (result.ok) {
			quota = result.value;
			denied = request && !quota.persistent;
		} else {
			error = result.error;
		}
		pending = null;
	}

	onMount(() => {
		void refresh();
	});
</script>

<section aria-labelledby="storage-quota-heading">
	<h2 id="storage-quota-heading">Device storage</h2>
	<div role="status">
		{#if pending}
			<p>
				{pending === 'request' ? 'Requesting persistent storage...' : 'Checking device storage...'}
			</p>
		{:else if quota}
			<p>Estimated storage used: {bytes(quota.usageBytes)} of {bytes(quota.quotaBytes)}.</p>
			{#if quota.persistent}
				<p>Persistent storage is enabled.</p>
			{:else if denied}
				<p>The browser did not grant persistent storage.</p>
			{:else}
				<p>Persistent storage is not enabled.</p>
			{/if}
		{/if}
	</div>
	{#if error}
		<p role="alert">{error}</p>
	{/if}
	{#if !quota?.persistent}
		<p>Request persistent storage to reduce the chance that the browser clears local data.</p>
		<button type="button" onclick={() => refresh(true)} disabled={pending !== null}>
			Request persistent storage
		</button>
	{/if}
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	button {
		min-height: 44px;
	}
	button:disabled {
		opacity: 0.75;
		cursor: wait;
	}
</style>
