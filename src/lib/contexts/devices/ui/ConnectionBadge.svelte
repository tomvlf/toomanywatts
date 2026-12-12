<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ConnectionDto } from '../application/dto';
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
		background: #e3e9f1;
		color: #26364d;
	}
	.connected {
		background: #d9f2ea;
		color: #0d5c4d;
	}
	.connecting,
	.reconnecting {
		background: #fdf0d2;
		color: #6b4a00;
	}
</style>
