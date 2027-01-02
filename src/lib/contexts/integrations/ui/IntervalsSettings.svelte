<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { resolve } from '$app/paths';
	import { formatDate, formatDateTime } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import { PLAN_ELSEWHERE } from '../application/dto';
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
	import { messages } from './messages';
	import { syncProblem } from './sync-problem';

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
		/** Pushes the coach's plan; replace takes the place of another device's plan. */
		syncPlan: (input?: {
			/** Skips the unchanged check. */
			force?: boolean;
			/** Takes the place of a plan made on another device. */
			replace?: boolean;
		}) => Promise<Result<PlanSyncOutcome | null>>;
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

	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();

	/** How the last sync went. */
	let sync = $state<SyncStatus | null>(null);

	/** The last pushed plan revision, and whether a local plan exists. */
	let planSync = $state<PlanSyncState | null>(null);
	let hasPlan = $state(false);
	/** Whether a plan was just imported; the calendar does not keep the training days. */
	let daysWanted = $state(false);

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
		/** How the last sync went; followed live while the panel is open (owner decision D8). */
		const readSync = () => {
			void readSyncStatus?.().then((read) => {
				if (read.ok) sync = read.value;
			});
			void readPlanSync().then((read) => {
				if (read.ok) planSync = read.value;
			});
			// The plan can be made or removed in another tab while this panel is open.
			void readHasPlan().then((read) => {
				if (read.ok) hasPlan = read.value;
			});
		};
		readSync();
		const syncTimer = setInterval(readSync, 5_000);
		readOAuthConfig?.().then((read) => {
			if (read.ok) oauthConfig = read.value;
		});
		/** Ask the browser again whether there is a connection. */
		const update = () => (online = navigator.onLine);
		addEventListener('online', update);
		addEventListener('offline', update);
		return () => {
			clearInterval(syncTimer);
			removeEventListener('online', update);
			removeEventListener('offline', update);
		};
	});

	/** Try the typed key; it is saved only when the website accepts it. */
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = status = '';
		const result = await settled(() => connect(key));
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		key = '';
		connection = result.value;
		status = m.connected_as(result.value.athleteName ?? result.value.athleteId);
	}

	/** Forget the key. */
	async function unlink() {
		busy = true;
		error = status = '';
		const result = await settled(() => disconnect());
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		connection = null;
		status = m.disconnected;
	}

	/** Start the OAuth flow: the browser navigates to Intervals.icu and comes back here. */
	async function startOAuth() {
		if (!beginOAuth) return;
		busy = true;
		error = status = '';
		const result = await settled(() => beginOAuth(window.location.origin));
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		window.location.assign(result.value);
	}

	/** Whether the calendar holds a plan made on another device. */
	const elsewhere = $derived(error === PLAN_ELSEWHERE || sync?.lastError === PLAN_ELSEWHERE);

	/** Push the coach's plan now, skipping the unchanged-revision check. */
	async function pushPlan(replace = false) {
		busy = true;
		error = status = '';
		const result = await settled(() => syncPlan({ force: true, replace }));
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		const outcome = result.value;
		status = outcome ? m.plan_sync_status(outcome.pushed, outcome.deleted) : m.plan_already_synced;
		const [read, last] = await Promise.all([readPlanSync(), readSyncStatus?.()]);
		if (read.ok) planSync = read.value;
		if (last?.ok) sync = last.value;
	}

	/** Import the plan from the calendar onto this instance. */
	async function pullPlan() {
		busy = true;
		error = status = '';
		const result = await settled(() => importPlan());
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		status = m.plan_imported(result.value.sessions);
		hasPlan = daysWanted = true;
	}

	/** A moment in words. */
	const formatTime = (at: number) => formatDateTime(at, 'day');
</script>

<div class="intervals">
	<p id="intervals-disclosure">{m.intervals_disclosure('intervals.icu')}</p>
	{#if !loaded}
		<p>{m.loading}</p>
	{:else if connection}
		<dl>
			<dt>{m.athlete}</dt>
			<dd>{connection.athleteName ?? '--'} ({connection.athleteId})</dd>
			<dt>{m.key_label}</dt>
			<dd>…{connection.keyHint}</dd>
			<dt>{m.connected}</dt>
			<dd>{formatDate(connection.connectedAt)}</dd>
			<dt>{m.plan_synced}</dt>
			<dd>
				{planSync && !planSync.unfinished
					? m.plan_synced_value(formatDate(planSync.syncedAt), planSync.revision)
					: '--'}
			</dd>
			{#if readSyncStatus}
				<dt>{m.synced}</dt>
				<dd>{sync?.lastOkAt ? formatTime(sync.lastOkAt) : '--'}</dd>
			{/if}
		</dl>
		{#if sync?.lastError && sync.lastError !== error}<p role="alert">
				{phrase(syncProblem(sync.lastError))}
			</p>{/if}
		<div class="plan-actions">
			<button type="button" onclick={() => pushPlan()} disabled={busy || !online}>
				{m.sync_plan_now}
			</button>
			<button type="button" onclick={pullPlan} disabled={busy || !online || hasPlan}>
				{m.import_plan}
			</button>
			{#if elsewhere && hasPlan}
				<button type="button" onclick={() => pushPlan(true)} disabled={busy || !online}>
					{m.replace_plan}
				</button>
			{/if}
		</div>
		{#if hasPlan}<p>{m.import_needs_empty}</p>{/if}
		<button type="button" onclick={unlink} disabled={busy}>{m.disconnect}</button>
		<IntervalsHistoryImport readStatus={readImportStatus} {importHistory} {online} />
		<IntervalsThresholds {importThresholds} {online} />
	{:else}
		{#if oauthConfig && beginOAuth}
			<!-- OAuth is possible on this deployment, so the pasted-key option stays hidden
				(owner decision 2026-12-31); without a route the key form is the way in. -->
			<button type="button" onclick={startOAuth} disabled={busy || !online}>
				{m.connect_with_intervals}
			</button>
		{:else}
			<form onsubmit={submit}>
				<label for="intervals-key">{m.api_key_label}</label>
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
					{busy ? m.checking : m.connect}
				</button>
				{#if !online}<p>{m.offline}</p>{/if}
			</form>
		{/if}
	{/if}
	<p role="status">{status}</p>
	{#if daysWanted}<p><a href={resolve('/coach')}>{m.choose_days}</a></p>{/if}
	<p role="alert">{phrase(syncProblem(error))}</p>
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
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-block: 0.5rem;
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
