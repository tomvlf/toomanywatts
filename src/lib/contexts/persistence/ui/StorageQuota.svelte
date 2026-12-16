<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { StorageQuota } from '../application/dto';
	import type { GetStorageQuota } from '../application/use-cases/GetStorageQuota';

	let { getQuota }: { getQuota: ReturnType<typeof GetStorageQuota> } = $props();
	let quota = $state<StorageQuota>();
	// A passive read and an explicit persistence request have different progress messages.
	let pending = $state<'read' | 'request' | null>('read');
	let error = $state('');
	const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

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
	 * The app asks for protection at launch; Settings shows the outcome and offers a manual
	 * retry only while storage is not protected.
	 */
	async function refresh(request = false) {
		pending = request ? 'request' : 'read';
		error = '';
		const result = await getQuota(request);
		if (result.ok) {
			quota = result.value;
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
			{:else if quota.lastRequest && !quota.lastRequest.granted}
				<p>
					The browser did not grant persistent storage (asked {day.format(quota.lastRequest.at)}).
				</p>
			{:else}
				<p>Persistent storage is not enabled.</p>
			{/if}
		{/if}
	</div>
	{#if error}
		<p role="alert">{error}</p>
	{/if}
	{#if quota && !quota.persistent}
		<p>
			Persistent storage reduces the chance that the browser clears local data. Installing the app
			makes the browser more likely to grant it.
		</p>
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
