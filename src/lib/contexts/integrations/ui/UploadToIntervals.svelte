<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDateTime } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import type { IntervalsConnection, UploadOutcome, UploadRecord } from '../application/dto';
	import { messages } from './messages';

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

	/** The active language's words; the layout re-mounts this section on a switch. */
	const m = messages();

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
		const result = await settled(() => upload(activityId));
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		uploaded = result.value;
		status = result.value.created ? m.uploaded_ok : m.uploaded_duplicate;
	}
</script>

{#if connected}
	<section class="upload" aria-labelledby="intervals-upload-heading">
		<h2 id="intervals-upload-heading">Intervals.icu</h2>
		<p id="intervals-upload-disclosure">{m.upload_disclosure}</p>
		{#if uploaded}<p>{m.uploaded_at(formatDateTime(uploaded.uploadedAt))}</p>{/if}
		<button
			type="button"
			onclick={send}
			disabled={busy || !online}
			aria-describedby="intervals-upload-disclosure"
		>
			{busy ? m.uploading : uploaded ? m.upload_again : m.upload}
		</button>
		{#if !online}<p>{m.offline}</p>{/if}
		<p role="status">{status}</p>
		<p role="alert">{phrase(error)}</p>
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
