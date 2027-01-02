<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { messages as words } from './messages';

	/**
	 * Failures of background work that follows a committed change: analysis, FTP estimates,
	 * coaching checks. The change itself is kept, so say so, show each distinct cause and
	 * let the athlete dismiss them (DESIGN.md rules 3 and 7). Offline support has its own
	 * message in the layout.
	 */
	let { messages, ondismiss }: { messages: readonly string[]; ondismiss: () => void } = $props();
	/** The active language's words; the layout re-mounts the shell on a switch. */
	const m = words();
</script>

{#if messages.length}
	<div class="failures" role="alert">
		<p>
			<strong>{m.background_failed}</strong>
		</p>
		<ul>
			{#each messages as message (message)}<li>{phrase(message)}</li>{/each}
		</ul>
		<button type="button" onclick={ondismiss}>{m.dismiss}</button>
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
