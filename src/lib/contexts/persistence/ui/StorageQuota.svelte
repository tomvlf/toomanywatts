<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The panel of Settings that shows how much room the data takes.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate } from '$lib/shared-kernel/format';
	import { onMount } from 'svelte';
	import type { StorageQuota } from '../application/dto';
	import type { GetStorageQuota } from '../application/use-cases/GetStorageQuota';
	import { bytes } from './bytes';
	import { messages } from './messages';

	/** What the page gives this component. */
	let { getQuota }: { getQuota: ReturnType<typeof GetStorageQuota> } = $props();
	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();
	/** The answer; undefined until it is read. */
	let quota = $state<StorageQuota>();
	// A passive read and an explicit persistence request have different progress messages.
	let pending = $state<'read' | 'request' | null>('read');
	/** What went wrong, in words. */
	let error = $state('');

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
	<h2 id="storage-quota-heading">{m.storage_heading}</h2>
	<div role="status">
		{#if pending}
			<p>{m.loading}</p>
		{:else if quota}
			<p>{bytes(quota.usageBytes)} / {bytes(quota.quotaBytes)}</p>
			{#if quota.persistent}
				<p>{m.persistent}</p>
			{:else if quota.lastRequest && !quota.lastRequest.granted}
				<p>{m.not_persistent_denied(formatDate(quota.lastRequest.at))}</p>
			{:else}
				<p>{m.not_persistent}</p>
			{/if}
		{/if}
	</div>
	{#if error}
		<p role="alert">{phrase(error)}</p>
	{/if}
	{#if quota && !quota.persistent}
		<button type="button" onclick={() => refresh(true)} disabled={pending !== null}>
			{m.make_persistent}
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
