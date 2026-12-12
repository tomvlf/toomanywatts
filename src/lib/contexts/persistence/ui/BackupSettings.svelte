<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { restoreToken } from '../application/dto';
	import type { ExportBackup } from '../application/use-cases/ExportBackup';
	import type { ImportBackup } from '../application/use-cases/ImportBackup';

	let {
		exportBackup,
		importBackup,
		onRestored
	}: {
		exportBackup: ReturnType<typeof ExportBackup>;
		importBackup: ReturnType<typeof ImportBackup>;
		onRestored: () => void;
	} = $props();
	// Both file actions share one busy state so a second picker cannot open mid-operation.
	let busy = $state(false);
	let confirmation = $state('');
	let status = $state('');
	let error = $state('');

	/** Start export on the user gesture; a download start is not confirmation of a saved file. */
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

	/**
	 * Submit typed confirmation to the use case before file selection. On success,
	 * notify the parent because the import replaced the local snapshot history.
	 */
	async function restore(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		status = 'Reading backup...';
		error = '';
		const result = await importBackup(confirmation);
		if (result.ok) {
			const { records, snapshots } = result.value;
			status = `Backup restored: ${records} data records and ${snapshots} saved snapshots. A new recovery snapshot was saved.`;
			confirmation = '';
			onRestored();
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
	<h3>Restore a backup</h3>
	<p id="backup-warning">
		Restoring replaces local data and snapshot history. API keys are not restored.
	</p>
	<form onsubmit={restore}>
		<label>
			Type {restoreToken} to restore a backup
			<input
				bind:value={confirmation}
				aria-describedby="backup-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>Choose backup and restore</button>
	</form>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{error}</p>{/if}
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	form {
		display: grid;
		gap: 0.5rem;
		justify-items: start;
	}
	input {
		display: block;
	}
	button,
	input {
		min-height: 44px;
	}
	button:disabled {
		opacity: 0.75;
		cursor: wait;
	}
</style>
