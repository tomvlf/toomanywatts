<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The small line drawings of the chat.
-->
<script lang="ts">
	import { sportIconPath } from '$lib/ui/sport-icon';
	/** The line icons of the chat prototype. Elements, not strings: the CSP forbids {@html}. */
	let {
		name,
		size = 24,
		width = 2.2
	}: {
		/** Which drawing. */
		name:
			| 'ask'
			| 'calendar'
			| 'check'
			| 'clock'
			| 'close'
			| 'flag'
			| 'food'
			| 'legs'
			| 'off'
			| 'pen'
			| 'plus'
			| 'ride'
			| 'row'
			| 'swim'
			| 'send'
			| 'stop'
			| 'up'
			| 'warn'
			| 'workout';
		/** How large, in pixels. */
		size?: number;
		/** How thick the lines are. */
		width?: number;
	} = $props();
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	fill="none"
	stroke="currentColor"
	stroke-width={width}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'ask'}
		<path
			d="M4.5 5h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H12l-5 4v-4H4.5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"
		/>
	{:else if name === 'calendar'}
		<rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
		<path d="M4 10h16M8.5 3v4M15.5 3v4" />
	{:else if name === 'check'}
		<path d="m5 12.5 4.5 4.5L19 7.5" />
	{:else if name === 'clock'}
		<circle cx="12" cy="12" r="8.5" />
		<path d="M12 7.5V12l3 2" />
	{:else if name === 'close'}
		<path d="m6 6 12 12M18 6 6 18" />
	{:else if name === 'flag'}
		<path d="M6 21V4l12 4-12 5" />
	{:else if name === 'food'}
		<path d="M10 3h4v3h-4zM8 6h8v14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1zM8 12h8" />
	{:else if name === 'legs'}
		<rect x="3" y="8" width="16" height="9" rx="2.5" />
		<path d="M21.5 11v3M6.5 11v3" />
	{:else if name === 'off'}
		<path
			d="M3 3l18 18M8.5 15.5a5 5 0 0 1 6-.5M5 11.5a10 10 0 0 1 4-2.3M13 8.7a10 10 0 0 1 6 2.8"
		/>
	{:else if name === 'pen'}
		<path d="M4 20h4L19 9l-4-4L4 16z" />
	{:else if name === 'plus'}
		<path d="M12 5v14M5 12h14" />
	{:else if name === 'ride'}
		<path d="M3 13h4l3-8 4 14 3-6h4" />
	{:else if name === 'swim' || name === 'row'}
		<path d={sportIconPath(name)} />
	{:else if name === 'send'}
		<path d="M12 19V5M6 11l6-6 6 6" />
	{:else if name === 'stop'}
		<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
	{:else if name === 'up'}
		<path d="M4 17 10 11l4 4 6-8M15 7h5v5" />
	{:else if name === 'warn'}
		<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.2" />
	{:else if name === 'workout'}
		<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
	{/if}
</svg>
