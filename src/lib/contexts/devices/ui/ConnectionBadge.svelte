<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The small label with the state of a connection.
-->
<script lang="ts">
	import type { ConnectionDto } from '../application/dto';
	/** The connection it is about. */
	let { row }: { row: ConnectionDto } = $props();
	// The immediate reconnect starts before the first failed attempt is counted.
	const text = $derived(
		{
			connecting: 'Connecting',
			connected: 'Connected',
			reconnecting: `Reconnecting (attempt ${row.attempt || 1})`,
			disconnected: 'Disconnected'
		}[row.state]
	);
</script>

<span class="badge {row.state}" role="status" aria-label="{row.protocol} {text}">{text}</span>

<style>
	.badge {
		display: inline-block;
		padding: 0.25rem 0.6rem;
		border-radius: 1rem;
		font-size: 1rem;
		font-weight: 600;
		background: var(--color-neutral-soft);
		color: var(--color-neutral-text);
	}
	.connected {
		background: var(--color-ok-soft);
		color: var(--color-ok-strong);
	}
	.connecting,
	.reconnecting {
		background: var(--color-warn-tint);
		color: var(--color-warn-text);
	}
</style>
