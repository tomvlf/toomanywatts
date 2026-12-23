<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/** An on/off switch with a 48 px target; its knob position shows the state besides color. */
	let {
		label,
		on,
		disabled = false,
		onchange
	}: { label: string; on: boolean; disabled?: boolean; onchange: (on: boolean) => void } = $props();
</script>

<button
	type="button"
	role="switch"
	aria-checked={on}
	aria-label={label}
	{disabled}
	onclick={() => onchange(!on)}
></button>

<style>
	button {
		flex: none;
		position: relative;
		width: 60px;
		height: 48px;
		margin-inline-end: 0.6rem;
		padding: 0;
		border: 0;
		border-radius: 0.7rem;
		background: none;
	}
	button::before,
	button::after {
		content: '';
		position: absolute;
	}
	button::before {
		inset: 8px 2px;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		box-shadow: inset 0 0 0 2px var(--color-control-border);
	}
	button::after {
		top: 14px;
		left: 8px;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--color-control-border);
		transition: transform 0.18s;
	}
	button[aria-checked='true']::before {
		background: var(--action);
		box-shadow: none;
	}
	button[aria-checked='true']::after {
		background: var(--color-on-action);
		transform: translateX(24px);
	}
	button:disabled {
		opacity: 0.6;
		cursor: wait;
	}
</style>
