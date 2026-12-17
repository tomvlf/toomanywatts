<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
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
		activityId: string;
		readConnection: () => Promise<Result<IntervalsConnection | null>>;
		readStatus: (id: string) => Promise<Result<UploadRecord | null>>;
		upload: (id: string) => Promise<Result<UploadOutcome>>;
	} = $props();

	let connected = $state(false);
	let uploaded = $state<UploadRecord | null>(null);
	let busy = $state(false);
	let error = $state('');
	let status = $state('');
	let online = $state(globalThis.navigator?.onLine !== false);

	$effect(() => {
		const id = activityId;
		error = status = '';
		Promise.all([readConnection(), readStatus(id)]).then(([connection, record]) => {
			connected = connection.ok && connection.value !== null;
			uploaded = record.ok ? record.value : null;
		});
		const update = () => (online = navigator.onLine);
		addEventListener('online', update);
		addEventListener('offline', update);
		return () => {
			removeEventListener('online', update);
			removeEventListener('offline', update);
		};
	});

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

	const formatWhen = (at: number) =>
		new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

{#if connected}
	<section class="upload" aria-labelledby="intervals-upload-heading">
		<h2 id="intervals-upload-heading">Intervals.icu</h2>
		<p id="intervals-upload-disclosure">
			Uploading sends this activity's recorded seconds (power, heart rate, cadence, speed) and its
			GPS track, if it has one, to intervals.icu.
		</p>
		{#if uploaded}<p>Uploaded {formatWhen(uploaded.uploadedAt)}.</p>{/if}
		<button
			type="button"
			onclick={send}
			disabled={busy || !online}
			aria-describedby="intervals-upload-disclosure"
		>
			{busy ? 'Uploading...' : uploaded ? 'Upload again' : 'Upload to Intervals.icu'}
		</button>
		{#if !online}<p>Upload needs a connection.</p>{/if}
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
