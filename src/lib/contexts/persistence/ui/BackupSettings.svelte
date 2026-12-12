<script lang="ts">
	import type { ExportBackup } from '../application/use-cases/ExportBackup';

	let { exportBackup }: { exportBackup: ReturnType<typeof ExportBackup> } = $props();
	let busy = $state(false);
	let status = $state('');
	let error = $state('');

	async function save() {
		busy = true;
		status = 'Preparing backup...';
		error = '';
		const result = await exportBackup();
		if (result.ok) {
			const { records, savedToFile } = result.value;
			status = savedToFile
				? `Backup saved (${records} records).`
				: `Backup download started (${records} records).`;
		} else {
			status = '';
			error = result.error;
		}
		busy = false;
	}
</script>

<section aria-labelledby="backup-heading">
	<h2 id="backup-heading">Backups</h2>
	<p>
		Save a copy of your local data. Backups may contain private training, location, and chat data.
	</p>
	<button type="button" onclick={save} disabled={busy}>Export backup</button>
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
