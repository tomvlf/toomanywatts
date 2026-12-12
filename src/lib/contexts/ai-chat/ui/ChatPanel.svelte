<script lang="ts">
	import type { SendMessage } from '../application/use-cases/SendMessage';
	let { send }: { send: ReturnType<typeof SendMessage> } = $props();
	let question = $state(''),
		response = $state(''),
		busy = $state(false);
	async function ask(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		response = '';
		try {
			for await (const part of send(question)) response += part.ok ? part.value : part.error;
		} catch (error) {
			response = `Chat unavailable: ${error}`;
		} finally {
			busy = false;
		}
	}
</script>

<h2>Ask about training</h2>
<p>
	Read-only advice. Only the selected conversation and one item you attach may be sent. No provider
	is connected yet.
</p>
<form onsubmit={ask}>
	<label>Question <input required maxlength="2000" bind:value={question} /></label>
	<button disabled={busy}>Ask</button>
</form>
<p role="status">{response}</p>
