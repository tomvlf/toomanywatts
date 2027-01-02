<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import type { Result } from '$lib/shared-kernel/types';
	import type { ColorSchemeChoice, ColorSchemeDto } from '../application/dto';
	import { applyColorScheme } from './color-scheme-dom';
	import { COLOR_SCHEMES, colorSchemeName } from './color-scheme-names';
	import { messages } from './messages';

	/**
	 * Color scheme chooser: one radio per palette, each with a live preview drawn from the
	 * palette's own tokens. The choice applies at once and stays on this device.
	 */
	let {
		readColorScheme,
		chooseColorScheme,
		apply = applyColorScheme
	}: {
		/** Reads the choice made earlier. */
		readColorScheme: () => Result<ColorSchemeDto>;
		/** Saves a new choice. */
		chooseColorScheme: (choice: ColorSchemeChoice) => Result<ColorSchemeDto>;
		/** Draws the app in the chosen colours. */
		apply?: (choice: ColorSchemeChoice) => unknown;
	} = $props();

	/** The active language's words; the layout re-mounts the panel on a switch. */
	const m = messages();
	// localStorage is synchronous, so the stored choice is read once while mounting.
	// svelte-ignore state_referenced_locally
	const found = readColorScheme();
	/** The colours in use. */
	let choice = $state<ColorSchemeChoice>(found.ok ? found.value.choice : 'system');
	/** What went wrong, in words; empty when nothing did. */
	let error = $state(found.ok ? '' : found.error);

	/** Save the picked colours and show them at once. */
	function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const chosen = chooseColorScheme(event.currentTarget.value as ColorSchemeChoice);
		if (chosen.ok) {
			choice = chosen.value.choice;
			apply(choice);
			error = '';
		} else {
			// The browser already moved the mark; put it back on the choice that still holds.
			const field = event.currentTarget.closest('fieldset');
			for (const radio of field?.querySelectorAll('input') ?? [])
				radio.checked = radio.value === choice;
			error = chosen.error;
		}
	}
</script>

<section aria-labelledby="color-scheme-heading">
	<h2 id="color-scheme-heading">{m.color_scheme_title}</h2>
	<fieldset aria-labelledby="color-scheme-heading">
		{#each COLOR_SCHEMES as value (value)}
			<label class="option">
				<span class="preview" aria-hidden="true">
					{#each value === 'system' ? ['sage', 'slate'] : [value] as scheme (scheme)}
						<span class="half" data-color-scheme={scheme}>
							<span class="side"></span>
							<span class="page"><span class="card"><span class="accent"></span></span></span>
						</span>
					{/each}
				</span>
				<span class="name">
					<input
						type="radio"
						name="color-scheme"
						{value}
						checked={choice === value}
						disabled={!found.ok}
						onchange={choose}
					/>
					{colorSchemeName(value)}
				</span>
			</label>
		{/each}
	</fieldset>
	<p role="status">{m.color_scheme_status(colorSchemeName(choice))}</p>
	<p role="alert">{phrase(error)}</p>
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	fieldset {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.option {
		display: grid;
		gap: 0.4rem;
		padding: 0.5rem;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		cursor: pointer;
	}
	.option:has(input:checked) {
		border-color: var(--action);
		box-shadow: 0 0 0 1px var(--action);
	}
	.option:has(input:focus-visible) {
		outline: 4px solid var(--color-focus);
		outline-offset: 2px;
	}
	.preview {
		display: flex;
		height: 4rem;
		border-radius: 0.5rem;
		overflow: hidden;
		border: 1px solid var(--color-border);
	}
	.half {
		display: flex;
		flex: 1;
		background: var(--color-bg);
	}
	.side {
		width: 28%;
		background: var(--color-sidebar);
	}
	.page {
		flex: 1;
		padding: 0.5rem;
	}
	.card {
		display: block;
		height: 100%;
		padding: 0.4rem;
		box-sizing: border-box;
		border: 1px solid var(--color-border);
		border-radius: 0.3rem;
		background: var(--color-surface);
	}
	.accent {
		display: block;
		width: 60%;
		height: 0.5rem;
		border-radius: 0.25rem;
		background: var(--action);
	}
	.name {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		font-weight: 650;
	}
	input {
		width: 1.25rem;
		height: 1.25rem;
		margin: 0;
		padding: 0;
		accent-color: var(--action);
	}
</style>
