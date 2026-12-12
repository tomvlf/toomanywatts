<script lang="ts">
	import { onMount } from 'svelte';
	import type { SnapshotInfo } from '../application/dto';
	import type { CreateSnapshot } from '../application/use-cases/CreateSnapshot';
	import type { ListSnapshots } from '../application/use-cases/ListSnapshots';

	let {
		createSnapshot,
		listSnapshots
	}: {
		createSnapshot: ReturnType<typeof CreateSnapshot>;
		listSnapshots: ReturnType<typeof ListSnapshots>;
	} = $props();
	let busy = $state(false);
	let snapshots = $state<SnapshotInfo[]>();
	let status = $state('');
	let error = $state('');
	const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

	async function refresh() {
		const result = await listSnapshots();
		if (result.ok) snapshots = result.value;
		else error = result.error;
	}
	onMount(() => {
		void refresh();
	});

	async function create() {
		busy = true;
		status = 'Creating snapshot...';
		error = '';
		const result = await createSnapshot();
		status = result.ok ? 'Recovery snapshot saved on this device.' : '';
		if (result.ok) await refresh();
		else error = result.error;
		busy = false;
	}
</script>

<section aria-labelledby="snapshots-heading">
	<h2 id="snapshots-heading">Recovery snapshots</h2>
	<p>Keep an on-device recovery copy. Only the 10 most recent snapshots are retained.</p>
	<button type="button" onclick={create} disabled={busy}>Create snapshot</button>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if snapshots?.length}
		<ul>
			{#each snapshots as snapshot (snapshot.id)}
				<li>
					<time datetime={snapshot.at}>{date.format(new Date(snapshot.at))}</time> —
					{snapshot.reason}, {snapshot.sizeBytes.toLocaleString()} bytes
				</li>
			{/each}
		</ul>
	{:else if snapshots}
		<p>No recovery snapshots yet.</p>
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
