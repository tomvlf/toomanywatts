<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate, formatDateTime } from '$lib/shared-kernel/format';
	import type { Result } from '$lib/shared-kernel/types';
	import type {
		HistoryImport,
		ImportProgress,
		ImportStatus,
		IntervalsConnection,
		PlanImportOutcome,
		PlanSyncOutcome,
		PlanSyncState,
		OAuthClientConfig,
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
		readSyncStatus,
		syncPlan,
		importPlan,
		readPlanSync,
		readHasPlan,
		readOAuthConfig,
		beginOAuth
	}: {
		/** Asks which account is connected. */
		readConnection: () => Promise<Result<IntervalsConnection | null>>;
		/** Tries a key and saves it. */
		connect: (key: string) => Promise<Result<IntervalsConnection>>;
		/** Forgets the key. */
		disconnect: () => Promise<Result<void>>;
		/** Asks how far the import got. */
		readImportStatus: () => Promise<Result<ImportStatus | null>>;
		/** Runs the import. */
		importHistory: (input: {
			/** The first day to import. */
			from: string;
			/** Stops the import when the athlete asks. */
			signal: AbortSignal;
			/** Hears how far it is. */
			onProgress: (progress: ImportProgress) => void;
		}) => Promise<Result<HistoryImport>>;
		/** Fetches threshold power and weight. */
		importThresholds: () => Promise<Result<ThresholdImport>>;
		/** The last background sync; absent hides the row. */
		readSyncStatus?: () => Promise<Result<SyncStatus | null>>;
		/** Pushes the coach's plan to the calendar; force skips the unchanged check. */
		syncPlan: (input?: { force?: boolean }) => Promise<Result<PlanSyncOutcome | null>>;
		/** Imports a coach plan from the calendar onto this instance. */
		importPlan: () => Promise<Result<PlanImportOutcome>>;
		/** The last pushed plan revision beside the link. */
		readPlanSync: () => Promise<Result<PlanSyncState | null>>;
		/** Whether a coaching plan exists locally; import is refused while one does. */
		readHasPlan: () => Promise<Result<boolean>>;
		/** The public OAuth client configuration; null hides the OAuth button. */
		readOAuthConfig?: () => Promise<Result<OAuthClientConfig | null>>;
		/** Starts the OAuth flow; the UI navigates to the returned authorize URL. */
		beginOAuth?: (origin: string) => Promise<Result<string>>;
	} = $props();

	/** How the last sync went. */
	let sync = $state<SyncStatus | null>(null);

	/** The last pushed plan revision, and whether a local plan exists. */
	let planSync = $state<PlanSyncState | null>(null);
	let hasPlan = $state(false);

	/** The connected account; null when there is none. */
	let connection = $state<IntervalsConnection | null>(null);
	/** Whether the account has been read. */
	let loaded = $state(false);
	/** The key as it is being typed. */
	let key = $state('');
	/** True while an action runs. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');
	/** What happened, in words. */
	let status = $state('');
	/** Whether there is a connection to the internet. */
	let online = $state(globalThis.navigator?.onLine !== false);
	/** The public OAuth client configuration; null when this deployment has no OAuth route. */
	let oauthConfig = $state<OAuthClientConfig | null>(null);

	$effect(() => {
		readConnection().then((read) => {
			if (read.ok) connection = read.value;
			else error = read.error;
			loaded = true;
		});
		readSyncStatus?.().then((read) => {
			if (read.ok) sync = read.value;
		});
		readPlanSync().then((read) => {
			if (read.ok) planSync = read.value;
		});
		readHasPlan().then((read) => {
			if (read.ok) hasPlan = read.value;
		});
		readOAuthConfig?.().then((read) => {
			if (read.ok) oauthConfig = read.value;
		});
		/** Ask the browser again whether there is a connection. */
		const update = () => (online = navigator.onLine);
		addEventListener('online', update);
		addEventListener('offline', update);
		return () => {
			removeEventListener('online', update);
			removeEventListener('offline', update);
		};
	});

	/** Try the typed key; it is saved only when the website accepts it. */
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

	/** Forget the key. */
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
		status = 'Disconnected. This browser forgot the connection; your activities stay.';
	}

	/** Start the OAuth flow: the browser navigates to Intervals.icu and comes back here. */
	async function startOAuth() {
		if (!beginOAuth) return;
		busy = true;
		error = status = '';
		const result = await beginOAuth(window.location.origin);
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		window.location.assign(result.value);
	}

	/** Push the coach's plan now, skipping the unchanged-revision check. */
	async function pushPlan() {
		busy = true;
		error = status = '';
		const result = await syncPlan({ force: true });
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		const outcome = result.value;
		status = outcome
			? `Plan synced: ${outcome.pushed} event(s), ${outcome.deleted} removed.`
			: 'Plan already synced.';
		const read = await readPlanSync();
		if (read.ok) planSync = read.value;
	}

	/** Import the plan from the calendar onto this instance. */
	async function pullPlan() {
		busy = true;
		error = status = '';
		const result = await importPlan();
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		status = `Plan imported: ${result.value.sessions} session(s).`;
		hasPlan = true;
	}

	/** A moment in words. */
	const formatTime = (at: number) => formatDateTime(at, 'day');
</script>

<div class="intervals">
	<p id="intervals-disclosure">
		The key or sign-in stays in this browser, sent only to <strong>intervals.icu</strong>, never
		backed up. Connected, the app syncs activities, the coach's plan (planned workouts with
		workout files), thresholds and wellness both ways in the background. Edits made on the
		Intervals.icu calendar are overwritten on the next sync.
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
			<dt>Plan synced</dt>
			<dd>{planSync ? `${formatDate(planSync.syncedAt)} · rev ${planSync.revision}` : '--'}</dd>
			{#if readSyncStatus}
				<dt>Synced</dt>
				<dd>{sync?.lastOkAt ? formatTime(sync.lastOkAt) : '--'}</dd>
			{/if}
		</dl>
		{#if sync?.lastError}<p role="alert">{sync.lastError}</p>{/if}
		<div class="plan-actions">
			<button type="button" onclick={pushPlan} disabled={busy || !online}>
				Sync plan now
			</button>
			<button type="button" onclick={pullPlan} disabled={busy || !online || hasPlan}>
				Import plan
			</button>
		</div>
		{#if hasPlan}<p>Import needs an empty plan: reset it in Coach first.</p>{/if}
		<button type="button" onclick={unlink} disabled={busy}>Disconnect</button>
		<IntervalsHistoryImport readStatus={readImportStatus} {importHistory} {online} />
		<IntervalsThresholds {importThresholds} {online} />
	{:else}
		{#if oauthConfig && beginOAuth}
			<button type="button" onclick={startOAuth} disabled={busy || !online}>
				Connect with Intervals.icu
			</button>
			<p class="or">or paste an API key:</p>
		{/if}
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
	.plan-actions {
		display: flex;
		gap: 0.5rem;
		margin-block: 0.5rem;
	}
	.or {
		margin: 0.25rem 0;
		font-size: 0.9rem;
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
