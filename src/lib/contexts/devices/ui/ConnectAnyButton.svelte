<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { devices } from '$lib/composition';
	import { afterRefusal, anyPickerReason, pickerCancelled } from './permission-copy';

	/**
	 * The one Connect button: opens a single browser picker for every supported device (only from
	 * this click), and the app detects the type. Failures keep the browser's words plus a next step.
	 */
	let { onchange = () => {} }: { onchange?: () => void } = $props();
	const id = $props.id();
	let busy = $state(false);
	let message = $state('');
	let help = $state<string | null>(null);
	const bluetoothAvailable =
		typeof navigator !== 'undefined' &&
		!!(navigator as Navigator & { bluetooth?: unknown }).bluetooth;

	async function connect() {
		busy = true;
		message = '';
		help = null;
		message = 'Waiting for the browser’s device list...';
		const result = await (await devices()).connectAny();
		if (result.ok) message = `Connected ${result.value.device?.name ?? 'the device'}.`;
		else if (pickerCancelled(result.error)) message = '';
		else {
			message = result.error;
			help = afterRefusal(result.error);
		}
		busy = false;
		onchange();
	}
</script>

<div class="connect-any">
	<button type="button" onclick={connect} disabled={busy} aria-describedby="{id}-reason">
		Connect a device
	</button>
	<!-- Why the picker opens, said before it opens (DESIGN.md rule 5). -->
	<p id="{id}-reason" class="reason">{anyPickerReason(bluetoothAvailable)}</p>
	<p role="status">{message}</p>
	{#if help}<p class="help">{help}</p>{/if}
</div>

<style>
	button {
		min-height: 48px;
		font-weight: 600;
	}
	.reason,
	.help {
		margin: 0.25rem 0;
		color: var(--color-muted);
	}
</style>
