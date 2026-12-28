<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * The line icons of the coach page prototype, same paths and stroke widths.
	 * Built as elements, not strings: {@html} is reserved for the drawings of src/lib/ui/art, which
	 * tests/agentic/drawings.test.ts guards in Drawing.svelte alone. The CSP itself forbids inline
	 * scripts and eval, not {@html}.
	 */
	let {
		name,
		size = 24,
		width = 2
	}: {
		/** Which icon to draw. */
		name: 'check' | 'close' | 'next' | 'back' | 'up' | 'plan' | 'warn' | 'play' | 'bike' | 'flag';
		/** Its size, in pixels. */
		size?: number;
		/** How thick its lines are. */
		width?: number;
	} = $props();

	/** The thickness that is used; some icons have their own. */
	const strokeWidth = $derived(
		name === 'check' ? 3 : name === 'next' || name === 'back' || name === 'up' ? 2.5 : width
	);
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	fill="none"
	stroke="currentColor"
	stroke-width={strokeWidth}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'check'}
		<path d="m5 12.5 4.5 4.5L19 7.5" />
	{:else if name === 'close'}
		<path d="M6 6l12 12M18 6 6 18" />
	{:else if name === 'next'}
		<path d="m9 5 7 7-7 7" />
	{:else if name === 'back'}
		<path d="m15 5-7 7 7 7" />
	{:else if name === 'up'}
		<path d="m5 15 7-7 7 7" />
	{:else if name === 'plan'}
		<path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
		<circle cx="16" cy="8" r="2.6" />
		<circle cx="8" cy="16" r="2.6" />
	{:else if name === 'warn'}
		<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.1" />
	{:else if name === 'play'}
		<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />
	{:else if name === 'flag'}
		<path d="M6 21V4h12l-3 4 3 4H6" />
	{:else if name === 'bike'}
		<circle cx="5.5" cy="16.5" r="3.5" />
		<circle cx="18.5" cy="16.5" r="3.5" />
		<path d="M5.5 16.5 9 9.5h6.7L12 16.5H5.5M12 16.5 8 6M6 6h4M18.5 16.5 14.5 5.5H17" />
	{/if}
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}
</style>
