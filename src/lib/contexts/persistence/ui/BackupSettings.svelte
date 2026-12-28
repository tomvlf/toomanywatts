<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Backups panel of Settings.
-->
<script lang="ts">
	import { restoreToken } from '../application/dto';
	import type { ExportBackup } from '../application/use-cases/ExportBackup';
	import type { ImportBackup } from '../application/use-cases/ImportBackup';

	/** What the page gives this component. */
	let {
		exportBackup,
		importBackup,
		onRestored
	}: {
		/** Saves a backup file. */
		exportBackup: ReturnType<typeof ExportBackup>;
		/** Restores one. */
		importBackup: ReturnType<typeof ImportBackup>;
		/** Runs after a restore, so the page can read everything again. */
		onRestored: () => void;
	} = $props();
	// Both file actions share one busy state so a second picker cannot open mid-operation.
	let busy = $state(false);
	/** The word the athlete typed. */
	let confirmation = $state('');
	/** What happened, in words. */
	let status = $state('');
	/** What went wrong, in words. */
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
	<button type="button" onclick={save} disabled={busy}>Export backup</button>
	<h3>Restore</h3>
	<p id="backup-warning">Replaces all local data.</p>
	<form onsubmit={restore}>
		<label>
			Type {restoreToken} to confirm
			<input
				bind:value={confirmation}
				aria-describedby="backup-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>Choose file</button>
	</form>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{error}</p>{/if}
	<h3>Switching between the app and the browser?</h3>
	<p>
		The Android app and the browser version keep separate data. Reimport your activities with a
		FIT file or an Intervals.icu sync; coach plans, settings and wellness history are recreated.
		Backups keep a copy — they are not a way to move data between the two.
	</p>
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
