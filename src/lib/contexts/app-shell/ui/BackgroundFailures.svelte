<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Failures of background work that follows a committed change: analysis, FTP estimates,
	 * coaching checks. The change itself is kept, so say so, show each distinct cause and
	 * let the athlete dismiss them (DESIGN.md rules 3 and 7). Offline support has its own
	 * message in the layout.
	 */
	let { messages, ondismiss }: { messages: readonly string[]; ondismiss: () => void } = $props();
</script>

{#if messages.length}
	<div class="failures" role="alert">
		<p>
			<strong>Some background work did not finish.</strong> Your saved activities and plan are kept.
		</p>
		<ul>
			{#each messages as message (message)}<li>{message}</li>{/each}
		</ul>
		<button type="button" onclick={ondismiss}>Dismiss</button>
	</div>
{/if}

<style>
	.failures {
		margin: 0 0 1rem;
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--color-warn-border);
		border-radius: 0.5rem;
		background: var(--color-warn-soft);
		color: var(--color-warn-text);
	}
	p,
	ul {
		margin: 0 0 0.5rem;
	}
	ul {
		padding-left: 1.25rem;
	}
	button {
		min-height: 3rem;
	}
</style>
