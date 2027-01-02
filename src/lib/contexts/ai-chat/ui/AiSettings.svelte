<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The settings of the chat: the key and the model.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import { DEFAULT_AI_MODEL, type AiConnection } from '../application/dto';
	import { aiRequestDisclosure } from './disclosure';
	import { messages } from './messages';

	/**
	 * Connect the AI advisor with the athlete's own Mistral key. The disclosure sits above
	 * the key field, so the athlete knows what may leave the device before anything is sent.
	 * Nothing is sent while typing. Leaving the filled-in key field, "Connect" and "List models"
	 * contact api.mistral.ai. The model choices come from Mistral's own list for the key; a free-text field remains
	 * as fallback when the list cannot be fetched (offline, key not yet verified).
	 */
	let {
		readConnection,
		connect,
		chooseModel,
		disconnect,
		listModels,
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
		/** Lists the models a key may use; uses the saved key when none is given. */
		listModels: (key?: string) => Promise<Result<readonly string[]>>;
		/** Called once a key works and is saved. */
		onconnect?: () => void;
	} = $props();

	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();
	/** The disclosure, in the active language. */
	const disclosure = aiRequestDisclosure();

	/** The connection; null when there is none. */
	let connection = $state<AiConnection | null>(null);
	/** Whether the connection has been read. */
	let loaded = $state(false);
	/** The key as it is being typed. */
	let key = $state('');
	/** The chosen or typed name of the model. */
	let model = $state(DEFAULT_AI_MODEL);
	/** The models Mistral lists for the key; null when not fetched or unavailable. */
	let availableModels = $state<readonly string[] | null>(null);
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
				if (read.value) {
					model = read.value.model;
					// Fetch the available models for the saved key so the dropdown can offer them.
					void fetchModels();
				}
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

	/** Fetch the models Mistral lists for the typed or saved key. */
	async function fetchModels(rawKey?: string) {
		const result = await listModels(rawKey);
		if (result.ok) {
			availableModels = result.value;
			// Keep the current model selected; fall back to the first available one.
			if (!result.value.includes(model) && result.value.length > 0) model = result.value[0];
		} else {
			availableModels = null;
		}
	}

	/** Try the typed key; it is saved only when it works. */
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = status = '';
		const result = await settled(() => connect(key, model.trim() || DEFAULT_AI_MODEL));
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		key = '';
		connection = result.value;
		status = m.connected_mistral(result.value.model);
		onconnect?.();
	}

	/** Save the other model. */
	async function saveModel() {
		busy = true;
		error = status = '';
		const result = await settled(() => chooseModel(model.trim() || DEFAULT_AI_MODEL));
		busy = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		connection = result.value;
		status = m.model_now(result.value.model);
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
		availableModels = null;
		status = m.disconnected_ai;
	}
</script>

<div class="ai">
	<p id="ai-disclosure">{disclosure}</p>
	{#if !loaded}
		<p>{m.loading}</p>
	{:else if connection}
		<dl>
			<dt>{m.provider}</dt>
			<dd>Mistral</dd>
			<dt>{m.model}</dt>
			<dd>{connection.model}</dd>
			<dt>{m.key_label}</dt>
			<dd>…{connection.keyHint}</dd>
			<dt>{m.connected}</dt>
			<dd>{formatDate(connection.connectedAt)}</dd>
		</dl>
		<form onsubmit={saveModel}>
			<label for="ai-model">{m.model}</label>
			{#if availableModels && availableModels.length > 0}
				<select id="ai-model" bind:value={model} disabled={busy}>
					{#each availableModels as name (name)}
						<option value={name}>{name}</option>
					{/each}
				</select>
			{:else}
				<input id="ai-model" bind:value={model} disabled={busy} />
			{/if}
			<button type="submit" disabled={busy || !online || !model.trim()}>{m.save_model}</button>
		</form>
		<button type="button" onclick={unlink} disabled={busy}>{m.disconnect}</button>
	{:else}
		<form onsubmit={submit}>
			<label for="ai-key">{m.api_key_label}</label>
			<input
				id="ai-key"
				type="password"
				autocomplete="off"
				spellcheck="false"
				bind:value={key}
				aria-describedby="ai-disclosure"
				disabled={busy}
				onblur={() => key.trim() && !availableModels && void fetchModels(key)}
			/>
			<label for="ai-model-new">{m.model}</label>
			{#if availableModels && availableModels.length > 0}
				<select id="ai-model-new" bind:value={model} disabled={busy}>
					{#each availableModels as name (name)}
						<option value={name}>{name}</option>
					{/each}
				</select>
			{:else}
				<input id="ai-model-new" bind:value={model} disabled={busy} />
			{/if}
			<button type="submit" disabled={busy || !online || !key.trim()}>
				{busy ? m.checking : m.connect}
			</button>
			{#if !online}<p>{m.offline}</p>{/if}
		</form>
	{/if}
	<p role="status">{status}</p>
	<p role="alert">{phrase(error)}</p>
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
	input,
	select {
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
