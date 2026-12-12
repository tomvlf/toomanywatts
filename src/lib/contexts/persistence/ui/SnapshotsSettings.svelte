<script lang="ts">
	import type { CreateSnapshot } from '../application/use-cases/CreateSnapshot';

	let { createSnapshot }: { createSnapshot: ReturnType<typeof CreateSnapshot> } = $props();
	let busy = $state(false);
	let status = $state('');
	let error = $state('');

	async function create() {
		busy = true;
		status = 'Creating snapshot...';
		error = '';
		const result = await createSnapshot();
		status = result.ok ? 'Recovery snapshot saved on this device.' : '';
		if (!result.ok) error = result.error;
		busy = false;
	}
</script>

<section aria-labelledby="snapshots-heading">
	<h2 id="snapshots-heading">Recovery snapshots</h2>
	<p>Keep an on-device recovery copy. Only the 10 most recent snapshots are retained.</p>
	<button type="button" onclick={create} disabled={busy}>Create snapshot</button>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{error}</p>{/if}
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
