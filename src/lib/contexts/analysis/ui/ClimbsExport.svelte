<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import type { Result } from '$lib/shared-kernel/types';
	import { messages } from './messages';

	/** The page's words. */
	const m = messages();

	/**
	 * Save every detected climb as a CSV file on this device. The file is written locally
	 * through the browser's save dialog; nothing is sent anywhere. A cancelled dialog is not
	 * a failure.
	 */
	let {
		exportClimbsCsv,
		save = async (csv: string) => {
			const { fileSave } = await import('browser-fs-access');
			await fileSave(new Blob([csv], { type: 'text/csv' }), {
				fileName: 'climbs.csv',
				extensions: ['.csv']
			});
		}
	}: {
		/** Makes the text of the file. */
		exportClimbsCsv: () => Promise<Result<string>>;
		/** Saves the file; tests give their own way. */
		save?: (csv: string) => Promise<void>;
	} = $props();

	/** True while the file is being made; the button is then off. */
	let exporting = $state(false);
	/** What went wrong, in words. */
	let error = $state('');
	/** What went well, in words. */
	let done = $state('');

	/** Makes the file and saves it. */
	async function exportCsv() {
		if (exporting) return;
		exporting = true;
		error = '';
		done = '';
		try {
			const csv = await exportClimbsCsv();
			if (!csv.ok) {
				error = csv.error;
				return;
			}
			await save(csv.value);
			done = m.climbs_exported;
		} catch (cause) {
			if (!(cause instanceof DOMException && cause.name === 'AbortError'))
				error = m.cannot_export_climbs(String(cause));
		} finally {
			exporting = false;
		}
	}
</script>

<section aria-labelledby="climbs-export-heading">
	<h2 id="climbs-export-heading">{m.climbs}</h2>
	<button type="button" disabled={exporting} onclick={exportCsv}>
		{exporting ? m.exporting : m.export_csv}
	</button>
	<p role="status">{done}</p>
	<p role="alert">{phrase(error)}</p>
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	button {
		min-height: 44px;
	}
</style>
