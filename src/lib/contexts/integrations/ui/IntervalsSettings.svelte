<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type {
		HistoryImport,
		ImportProgress,
		ImportStatus,
		IntervalsConnection,
		SyncStatus,
		ThresholdImport
	} from '../application/dto';
	import IntervalsHistoryImport from './IntervalsHistoryImport.svelte';
	import IntervalsThresholds from './IntervalsThresholds.svelte';

	/**
	 * Connect Intervals.icu with the athlete's own API key. The disclosure sits above the key
	 * field, so the athlete knows what may leave the device before anything is sent. Nothing
	 * is sent while typing: only "Test and connect" contacts intervals.icu.
	 */
	let {
		readConnection,
		connect,
		disconnect,
		readImportStatus,
		importHistory,
		importThresholds,
		readSyncStatus
	}: {
		readConnection: () => Promise<Result<IntervalsConnection | null>>;
		connect: (key: string) => Promise<Result<IntervalsConnection>>;
		disconnect: () => Promise<Result<void>>;
		readImportStatus: () => Promise<Result<ImportStatus | null>>;
		importHistory: (input: {
			from: string;
			signal: AbortSignal;
			onProgress: (progress: ImportProgress) => void;
		}) => Promise<Result<HistoryImport>>;
		importThresholds: () => Promise<Result<ThresholdImport>>;
		/** The last background sync; absent hides the row. */
		readSyncStatus?: () => Promise<Result<SyncStatus | null>>;
	} = $props();

	let sync = $state<SyncStatus | null>(null);

	let connection = $state<IntervalsConnection | null>(null);
	let loaded = $state(false);
	let key = $state('');
	let busy = $state(false);
	let error = $state('');
	let status = $state('');
	let online = $state(globalThis.navigator?.onLine !== false);

	$effect(() => {
		readConnection().then((read) => {
			if (read.ok) connection = read.value;
			else error = read.error;
			loaded = true;
		});
		readSyncStatus?.().then((read) => {
			if (read.ok) sync = read.value;
		});
		const update = () => (online = navigator.onLine);
		addEventListener('online', update);
		addEventListener('offline', update);
		return () => {
			removeEventListener('online', update);
			removeEventListener('offline', update);
		};
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = status = '';
		const result = await connect(key);
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		key = '';
		connection = result.value;
		status = `Connected to Intervals.icu as ${result.value.athleteName ?? result.value.athleteId}.`;
	}

	async function unlink() {
		busy = true;
		error = status = '';
		const result = await disconnect();
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		connection = null;
		status = 'Disconnected. The key is gone from this browser; your activities stay.';
	}

	const formatTime = (at: number) =>
		new Date(at).toLocaleString(undefined, {
			day: 'numeric',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});
	const formatDate = (at: number) =>
		new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<div class="intervals">
	<p id="intervals-disclosure">
		Key stays in this browser, sent only to <strong>intervals.icu</strong>, never backed up.
		Connected, the app syncs activities, plans, thresholds and wellness both ways in the background.
	</p>
	{#if !loaded}
		<p>Loading…</p>
	{:else if connection}
		<dl>
			<dt>Athlete</dt>
			<dd>{connection.athleteName ?? '--'} ({connection.athleteId})</dd>
			<dt>Key</dt>
			<dd>…{connection.keyHint}</dd>
			<dt>Connected</dt>
			<dd>{formatDate(connection.connectedAt)}</dd>
			{#if readSyncStatus}
				<dt>Synced</dt>
				<dd>{sync?.lastOkAt ? formatTime(sync.lastOkAt) : '--'}</dd>
			{/if}
		</dl>
		{#if sync?.lastError}<p role="alert">{sync.lastError}</p>{/if}
		<button type="button" onclick={unlink} disabled={busy}>Disconnect</button>
		<IntervalsHistoryImport readStatus={readImportStatus} {importHistory} {online} />
		<IntervalsThresholds {importThresholds} {online} />
	{:else}
		<form onsubmit={submit}>
			<label for="intervals-key">API key</label>
			<input
				id="intervals-key"
				type="password"
				autocomplete="off"
				spellcheck="false"
				bind:value={key}
				aria-describedby="intervals-disclosure"
				disabled={busy}
			/>
			<button type="submit" disabled={busy || !online || !key.trim()}>
				{busy ? 'Checking…' : 'Connect'}
			</button>
			{#if !online}<p>Offline</p>{/if}
		</form>
	{/if}
	<p role="status">{status}</p>
	<p role="alert">{error}</p>
</div>

<style>
	.intervals {
		margin-block-end: 1rem;
	}
	form {
		display: grid;
		gap: 0.5rem;
		max-width: 28rem;
	}
	input {
		min-height: 44px;
		font: inherit;
	}
	button {
		min-height: 44px;
		justify-self: start;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.25rem 1rem;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0;
	}
</style>
