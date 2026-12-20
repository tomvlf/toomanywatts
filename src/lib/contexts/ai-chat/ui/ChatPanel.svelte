<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { SendMessage } from '../application/use-cases/SendMessage';
	import { SPORTS } from '$lib/shared-kernel/sports';
	// Unlike the cockpit, chat starts with no sport context. Selection must be deliberate.
	// `all` selects every registered sport, so a sport added later is included too.
	let sport = $state('');
	const selected = () => (sport === 'all' ? Object.keys(SPORTS) : sport ? [sport] : []);
	let { send }: { send: ReturnType<typeof SendMessage> } = $props();
	let question = $state(''),
		response = $state(''),
		busy = $state(false);
	/** Replace the prior answer and append streamed output as plain text, never as HTML or actions. */
	async function ask(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		response = '';
		try {
			for await (const part of send(question, selected()))
				response += part.ok ? part.value : part.error;
		} catch (error) {
			response = `Chat unavailable: ${error}`;
		} finally {
			busy = false;
		}
	}
</script>

<h2>Ask</h2>
<p>Read-only · sends only your question and selected sports</p>
<form class="training-fields" onsubmit={ask}>
	<label>
		Sport
		<select bind:value={sport}>
			<option value="">No sport selected</option>
			<option value="all">All sports</option>
			{#each Object.values(SPORTS) as item (item.id)}
				<option value={item.id}>{item.label}</option>
			{/each}
		</select>
	</label>
	<label>Question <input required maxlength="2000" bind:value={question} /></label>
	<button disabled={busy}>Ask</button>
</form>
<p role="status">{response}</p>

<style>
	form button {
		flex: 0 0 auto;
		min-height: 44px;
	}
</style>
