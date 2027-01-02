<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	// The app's one panel (DESIGN.md "Shapes"): a real <dialog> with showModal(), a bottom sheet on
	// phones and a side panel from 900 px. Title focused on opening, Escape and a tap beside it
	// close it, and the browser returns focus to where it came from.
	import { onMount, type Snippet } from 'svelte';
	import { messages } from '$lib/ui/messages';

	/** What the page gives this component. */
	let {
		title,
		open = $bindable(false),
		large = false,
		night = false,
		inAddress = false,
		pull = false,
		first,
		onclose,
		children
	}: {
		/** The heading. */
		title: string;
		/** Whether it is open. */
		open?: boolean;
		/** Room for tables and search results: the whole phone, most of a wide screen. */
		large?: boolean;
		/** The ride's dark palette, in every scheme. */
		night?: boolean;
		/** The page's address opens it, so the router closes it on Back (ui/back.ts). */
		inAddress?: boolean;
		/** On a phone, pulling it down from its top closes it too. Not for a sheet with a form. */
		pull?: boolean;
		/** What takes the focus on opening instead of the title. */
		first?: () => HTMLElement | undefined;
		/** Called after it closed. */
		onclose?: () => void;
		/** What is in it. */
		children: Snippet;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();

	/** The panel on screen. */
	let dialog = $state<HTMLDialogElement>();
	/** Its heading on screen. */
	let heading = $state<HTMLElement>();
	/** Whether this sheet is being removed rather than closed by the reader. */
	let disposed = false;

	$effect(() => {
		if (!dialog || dialog.open === open) return;
		if (open) {
			dialog.showModal();
			(first?.() ?? heading)?.focus();
		} else dialog.close();
	});
	// A sheet that is taken away while open still gives the focus back. Its delayed close event
	// must not ask the page to go Back: another sheet may already have replaced it.
	onMount(() => () => {
		disposed = true;
		dialog?.close();
	});

	/** Whether a pointer event fell on the backdrop: the dialog's own padding is not beside it. */
	function beside(event: MouseEvent) {
		if (event.target !== dialog) return false;
		const { left, right, top, bottom } = dialog!.getBoundingClientRect();
		const { clientX: x, clientY: y } = event;
		return x < left || x > right || y < top || y > bottom;
	}
	/** A drag that starts inside, such as selecting a value, never closes the sheet. */
	let pressedBeside = false;

	/** Pulled down further than this, the sheet closes; less springs back. */
	const PULL_PX = 110;
	/** Where the finger came down, while the sheet stood at its top as a panel from below. */
	let grabbed: { x: number; y: number } | null = null;
	/** How far it is pulled down now, in pixels. */
	let pulled = $state(0);
	/** Remember where the finger came down, if the panel may be pulled from there. */
	function grab({ touches }: TouchEvent) {
		const free = pull && touches.length === 1 && dialog!.scrollTop <= 0;
		grabbed =
			free && !matchMedia('(min-width: 900px)').matches
				? { x: touches[0].clientX, y: touches[0].clientY }
				: null;
	}
	/** Move the panel along with the finger. */
	function drag({ touches }: TouchEvent) {
		if (!grabbed) return;
		const down = touches[0].clientY - grabbed.y;
		// A second finger or a sideways swipe is something else.
		if (touches.length > 1 || (!pulled && Math.abs(touches[0].clientX - grabbed.x) > down))
			pulled = 0;
		else pulled = Math.max(0, down);
	}
	/** Close it when it was pulled far enough; otherwise it springs back. */
	function release() {
		if (pulled > PULL_PX) open = false;
		grabbed = null;
		pulled = 0;
	}
</script>

<dialog
	bind:this={dialog}
	class={['sheet', { large, night, pulled: pulled > 0 }]}
	style:translate={pulled > 0 ? `0 ${pulled}px` : null}
	data-in-address={inAddress || undefined}
	aria-label={title}
	ontouchstart={grab}
	ontouchmove={drag}
	ontouchend={release}
	ontouchcancel={() => {
		grabbed = null;
		pulled = 0;
	}}
	onpointerdown={(event) => (pressedBeside = beside(event))}
	onclick={(event) => {
		if (pressedBeside && beside(event)) open = false;
	}}
	oncancel={(event) => {
		// Closed through `open`, in this task, so a tap that opens it again right after Escape is
		// not lost to the browser's own later close. A file field's cancel also arrives here.
		if (event.target !== dialog) return;
		event.preventDefault();
		open = false;
	}}
	onclose={() => {
		// This event comes after the close: a sheet opened again by then stays open.
		if (disposed || dialog?.open) return;
		if (open) open = false;
		onclose?.();
	}}
>
	<div class="sheet-top">
		<h2 bind:this={heading} tabindex="-1">{title}</h2>
		<button type="button" class="round" aria-label={m.close} onclick={() => (open = false)}>
			<svg
				viewBox="0 0 24 24"
				width="22"
				height="22"
				fill="none"
				stroke="currentColor"
				stroke-width="2.4"
				stroke-linecap="round"
				aria-hidden="true"
			>
				<path d="M6 6l12 12M18 6 6 18" />
			</svg>
		</button>
	</div>
	<div class="body">
		<!-- A mistake inside one sheet must not take the whole page with it. -->
		<svelte:boundary>
			{@render children()}
			{#snippet failed(error)}
				<p role="alert">{phrase(m.sheet_failed(String(error)))}</p>
			{/snippet}
		</svelte:boundary>
	</div>
</dialog>

<style>
	.sheet {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		max-height: 92dvh;
		margin: auto 0 0;
		--sheet-head: 4.5rem;
		--sheet-pad: 1.25rem;
		padding: 0 var(--sheet-pad) max(1.25rem, env(safe-area-inset-bottom));
		border: 0;
		border-radius: 24px 24px 0 0;
		background: var(--color-surface);
		color: var(--color-text);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.sheet::backdrop {
		background: var(--color-veil);
	}
	.sheet-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		position: sticky;
		z-index: 3;
		top: 0;
		box-sizing: border-box;
		height: var(--sheet-head);
		margin-bottom: 0.25rem;
		background: inherit;
	}
	.sheet-top h2 {
		margin: 0;
		/* A long title takes two lines on a phone; both must stay inside the head. */
		font-size: clamp(1.5rem, 7vw, 1.75rem);
		text-wrap: balance;
		font-weight: 700;
		line-height: 1.1;
	}
	.sheet-top h2:focus-visible {
		outline: none;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		cursor: pointer;
	}
	.round:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.large {
		height: 100dvh;
		max-height: none;
		border-radius: 0;
	}
	.night {
		--color-surface: var(--color-record-panel);
		--color-surface-sunken: var(--color-record-key);
		--color-text: var(--color-record-ink);
		--color-text-strong: var(--color-record-ink);
		--color-muted: var(--color-record-muted);
		--color-border: var(--color-record-soft);
		--color-border-soft: var(--color-record-soft);
		--color-danger: var(--color-record-bad);
		--action: var(--color-record-ink);
		--color-on-action: var(--color-record-bg);
		--color-focus: var(--color-record-mark);
	}
	@media (min-width: 900px) {
		.sheet {
			width: 30rem;
			height: 100dvh;
			max-height: none;
			margin: 0 0 0 auto;
			border-radius: 24px 0 0 24px;
			--sheet-head: 5rem;
			--sheet-pad: 1.75rem;
		}
		.sheet.large {
			width: min(75rem, 100vw - 6rem);
		}
	}
	/* In from its own edge and back out: up on phones, sideways as a side panel. */
	@media (prefers-reduced-motion: no-preference) {
		.sheet {
			--away: 0 100%;
			translate: var(--away);
			transition:
				translate 0.26s cubic-bezier(0.2, 0.8, 0.2, 1),
				overlay 0.26s allow-discrete,
				display 0.26s allow-discrete;
		}
		.sheet::backdrop {
			opacity: 0;
			transition:
				opacity 0.26s,
				overlay 0.26s allow-discrete,
				display 0.26s allow-discrete;
		}
		.sheet[open] {
			translate: 0 0;
		}
		/* Under the finger, without delay. */
		.sheet.pulled {
			transition: none;
		}
		.sheet[open]::backdrop {
			opacity: 1;
		}
		@starting-style {
			.sheet[open] {
				translate: var(--away);
			}
			.sheet[open]::backdrop {
				opacity: 0;
			}
		}
	}
	@media (prefers-reduced-motion: no-preference) and (min-width: 900px) {
		.sheet {
			--away: 100% 0;
		}
	}
</style>
