<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The settings of the chat: the key and the model.
-->
<script lang="ts">
	import { formatDate } from '$lib/shared-kernel/format';
	import type { Result } from '$lib/shared-kernel/types';
	import { DEFAULT_AI_MODEL, type AiConnection } from '../application/dto';
	import { AI_REQUEST_DISCLOSURE } from './disclosure';

	/**
	 * Connect the AI advisor with the athlete's own Mistral key. The disclosure sits above
	 * the key field, so the athlete knows what may leave the device before anything is sent.
	 * Nothing is sent while typing: only "Connect" contacts api.mistral.ai.
	 */
	let {
		readConnection,
		connect,
		chooseModel,
		disconnect,
		onconnect
	}: {
		/** Asks how the chat is connected. */
		readConnection: () => Promise<Result<AiConnection | null>>;
		/** Tries a key and saves it. */
		connect: (key: string, model: string) => Promise<Result<AiConnection>>;
		/** Changes the model. */
		chooseModel: (model: string) => Promise<Result<AiConnection>>;
		/** Forgets the key. */
		disconnect: () => Promise<Result<void>>;
		/** Called once a key works and is saved. */
		onconnect?: () => void;
	} = $props();

	/** The connection; null when there is none. */
	let connection = $state<AiConnection | null>(null);
	/** Whether the connection has been read. */
	let loaded = $state(false);
	/** The key as it is being typed. */
	let key = $state('');
	/** The typed name of the model. */
	let model = $state(DEFAULT_AI_MODEL);
	/** True while an action runs; the buttons are then off. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');
	/** What happened, in words. */
	let status = $state('');
	/** Whether there is a connection to the internet. */
	let online = $state(globalThis.navigator?.onLine !== false);

	$effect(() => {
		readConnection().then((read) => {
			if (read.ok) {
				connection = read.value;
				if (read.value) model = read.value.model;
			} else error = read.error;
			loaded = true;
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

	/** Try the typed key; it is saved only when it works. */
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = status = '';
		const result = await connect(key, model.trim() || DEFAULT_AI_MODEL);
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		key = '';
		connection = result.value;
		status = `Connected to Mistral with model ${result.value.model}.`;
		onconnect?.();
	}

	/** Save the other model. */
	async function saveModel() {
		busy = true;
		error = status = '';
		const result = await chooseModel(model.trim() || DEFAULT_AI_MODEL);
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		connection = result.value;
		status = `Model is now ${result.value.model}.`;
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
		status = 'Disconnected. The key is gone from this browser. Your chats stay on this device.';
	}
</script>

<div class="ai">
	<p id="ai-disclosure">{AI_REQUEST_DISCLOSURE}</p>
	{#if !loaded}
		<p>Loading…</p>
	{:else if connection}
		<dl>
			<dt>Provider</dt>
			<dd>Mistral</dd>
			<dt>Model</dt>
			<dd>{connection.model}</dd>
			<dt>Key</dt>
			<dd>…{connection.keyHint}</dd>
			<dt>Connected</dt>
			<dd>{formatDate(connection.connectedAt)}</dd>
		</dl>
		<form onsubmit={saveModel}>
			<label for="ai-model">Model</label>
			<input id="ai-model" bind:value={model} disabled={busy} />
			<button type="submit" disabled={busy || !online || !model.trim()}>Save model</button>
		</form>
		<button type="button" onclick={unlink} disabled={busy}>Disconnect</button>
	{:else}
		<form onsubmit={submit}>
			<label for="ai-key">API key</label>
			<input
				id="ai-key"
				type="password"
				autocomplete="off"
				spellcheck="false"
				bind:value={key}
				aria-describedby="ai-disclosure"
				disabled={busy}
			/>
			<label for="ai-model-new">Model</label>
			<input id="ai-model-new" bind:value={model} disabled={busy} />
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
	.ai {
		margin-block-end: 1rem;
	}
	form {
		display: grid;
		gap: 0.5rem;
		max-width: 28rem;
		margin-block-end: 0.5rem;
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
