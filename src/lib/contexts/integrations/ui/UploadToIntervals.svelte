<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDateTime } from '$lib/shared-kernel/format';
	import type { Result } from '$lib/shared-kernel/types';
	import type { IntervalsConnection, UploadOutcome, UploadRecord } from '../application/dto';

	/**
	 * Upload this one activity to Intervals.icu when the athlete asks. Shown only while this
	 * browser is connected; the line above the button says what is sent and where. Success is
	 * reported only after Intervals.icu confirmed the upload.
	 */
	let {
		activityId,
		readConnection,
		readStatus,
		upload
	}: {
		/** The activity on screen. */
		activityId: string;
		/** Asks which account is connected. */
		readConnection: () => Promise<Result<IntervalsConnection | null>>;
		/** Asks whether the activity was sent before. */
		readStatus: (id: string) => Promise<Result<UploadRecord | null>>;
		/** Sends it. */
		upload: (id: string) => Promise<Result<UploadOutcome>>;
	} = $props();

	/** Whether an account is connected. */
	let connected = $state(false);
	/** When it was sent; null when it was not. */
	let uploaded = $state<UploadRecord | null>(null);
	/** True while sending. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');
	/** What happened, in words. */
	let status = $state('');
	/** Whether there is a connection to the internet. */
	let online = $state(globalThis.navigator?.onLine !== false);

	$effect(() => {
		const id = activityId;
		error = status = '';
		Promise.all([readConnection(), readStatus(id)]).then(([connection, record]) => {
			connected = connection.ok && connection.value !== null;
			uploaded = record.ok ? record.value : null;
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

	/** Send the activity and show the answer. */
	async function send() {
		busy = true;
		error = status = '';
		const result = await upload(activityId);
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		uploaded = result.value;
		status = result.value.created
			? 'Uploaded to Intervals.icu.'
			: 'Intervals.icu already had this activity; nothing was duplicated.';
	}
</script>

{#if connected}
	<section class="upload" aria-labelledby="intervals-upload-heading">
		<h2 id="intervals-upload-heading">Intervals.icu</h2>
		<p id="intervals-upload-disclosure">Sends samples and GPS track to intervals.icu</p>
		{#if uploaded}<p>Uploaded {formatDateTime(uploaded.uploadedAt)}</p>{/if}
		<button
			type="button"
			onclick={send}
			disabled={busy || !online}
			aria-describedby="intervals-upload-disclosure"
		>
			{busy ? 'Uploading…' : uploaded ? 'Upload again' : 'Upload'}
		</button>
		{#if !online}<p>Offline</p>{/if}
		<p role="status">{status}</p>
		<p role="alert">{error}</p>
	</section>
{/if}

<style>
	.upload {
		margin-block: 1.5rem;
	}
	button {
		min-height: 44px;
	}
</style>
