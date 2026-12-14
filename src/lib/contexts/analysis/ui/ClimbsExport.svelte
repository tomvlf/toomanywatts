<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';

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
		exportClimbsCsv: () => Promise<Result<string>>;
		save?: (csv: string) => Promise<void>;
	} = $props();

	let exporting = $state(false);
	let error = $state('');
	let done = $state('');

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
			done = 'Climbs exported as climbs.csv.';
		} catch (cause) {
			if (!(cause instanceof DOMException && cause.name === 'AbortError'))
				error = `Cannot export climbs: ${String(cause)}`;
		} finally {
			exporting = false;
		}
	}
</script>

<section aria-labelledby="climbs-export-heading">
	<h2 id="climbs-export-heading">Climbs</h2>
	<p id="climbs-export-help">
		Every climb detected in your saved rides, one row each, as a CSV file for a spreadsheet. The
		file is saved on this device.
	</p>
	<button
		type="button"
		disabled={exporting}
		aria-describedby="climbs-export-help"
		onclick={exportCsv}
	>
		{exporting ? 'Exporting climbs…' : 'Export all climbs as CSV'}
	</button>
	<p role="status">{done}</p>
	<p role="alert">{error}</p>
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	button {
		min-height: 44px;
	}
</style>
