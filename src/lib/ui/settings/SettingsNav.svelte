<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Jump list for the Settings cards. Every section stays on the page, so the list only
	 * moves focus and scroll; it never hides a section the way tabs would.
	 */
	let { sections }: { sections: readonly { id: string; title: string }[] } = $props();
</script>

<nav class="settings-nav" aria-label="Settings sections">
	<!-- Links without a list: some flows on this page find "the" list by role. -->
	<div class="chips">
		{#each sections as section (section.id)}
			<a href={`#${section.id}`}>{section.title}</a>
		{/each}
	</div>
</nav>

<style>
	/* base.css turns every <nav> into the phone tab bar; this one stays in the page flow. */
	.settings-nav {
		position: sticky;
		top: 0;
		bottom: auto;
		z-index: 1;
		display: block;
		background: var(--color-bg);
		border: 0;
		padding: 0.25rem 0;
		margin-block-end: 1rem;
		min-width: 0;
	}
	.chips {
		display: flex;
		gap: 0.5rem;
		/* Room for the 4 px focus outline inside the scroll box. */
		padding: 0.4rem;
		overflow-x: auto;
	}
	a {
		flex: none;
		min-height: 48px;
		padding: 0 1rem;
		border: 1px solid var(--color-rule);
		border-radius: 999px;
		background: var(--color-surface);
		color: var(--action);
		font-size: 1rem;
		text-decoration: none;
		white-space: nowrap;
	}
	a:hover {
		text-decoration: underline;
	}
	@media (min-width: 900px) {
		.settings-nav {
			top: 1rem;
			align-self: start;
			margin: 0;
		}
		.chips {
			flex-direction: column;
			align-items: start;
			overflow: visible;
		}
		a {
			border-color: transparent;
			background: none;
			border-radius: 0.45rem;
		}
	}
</style>
