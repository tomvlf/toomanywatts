<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Backups panel of Settings.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled } from '$lib/shared-kernel/types';
	import { restoreToken } from '../application/dto';
	import type { ExportBackup } from '../application/use-cases/ExportBackup';
	import type { ImportBackup } from '../application/use-cases/ImportBackup';
	import { messages } from './messages';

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
	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();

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
		status = m.preparing_backup;
		error = '';
		const result = await settled(() => exportBackup());
		if (result.ok) {
			const { records, savedToFile } = result.value;
			status = savedToFile ? m.backup_saved(records) : m.backup_download_started(records);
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
		status = m.reading_backup;
		error = '';
		const result = await settled(() => importBackup(confirmation));
		if (result.ok) {
			const { records, snapshots } = result.value;
			status = m.backup_restored(records, snapshots);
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
	<h2 id="backup-heading">{m.backups_heading}</h2>
	<button type="button" onclick={save} disabled={busy}>{m.export_backup}</button>
	<h3>{m.restore_heading}</h3>
	<p id="backup-warning">{m.backup_warning}</p>
	<form onsubmit={restore}>
		<label>
			{m.type_to_confirm(restoreToken)}
			<input
				bind:value={confirmation}
				aria-describedby="backup-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>{m.choose_file}</button>
	</form>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
	<h3>{m.switching_heading}</h3>
	<p>{m.switching_body}</p>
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
