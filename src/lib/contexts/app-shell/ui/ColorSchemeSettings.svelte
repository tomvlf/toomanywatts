<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { ColorSchemeChoice, ColorSchemeDto } from '../application/dto';
	import { applyColorScheme } from './color-scheme-dom';

	/**
	 * Color scheme chooser: one radio per palette, each with a live preview drawn from the
	 * palette's own tokens. The choice applies at once and stays on this device.
	 */
	let {
		readColorScheme,
		chooseColorScheme,
		apply = applyColorScheme
	}: {
		readColorScheme: () => Result<ColorSchemeDto>;
		chooseColorScheme: (choice: ColorSchemeChoice) => Result<ColorSchemeDto>;
		apply?: (choice: ColorSchemeChoice) => unknown;
	} = $props();

	const OPTIONS: readonly (readonly [ColorSchemeChoice, string])[] = [
		['system', 'Match device'],
		['brand', 'Brand light'],
		['sage', 'Sage light'],
		['paper', 'Warm paper'],
		['slate', 'Slate night'],
		['charcoal', 'Soft charcoal'],
		['dusk', 'Dusk blue'],
		['volt', 'Volt'],
		['graphite', 'Graphite mono'],
		['plum', 'Deep plum']
	];
	const nameOf = (choice: ColorSchemeChoice) =>
		OPTIONS.find(([value]) => value === choice)?.[1] ?? choice;

	// localStorage is synchronous, so the stored choice is read once while mounting.
	// svelte-ignore state_referenced_locally
	const found = readColorScheme();
	let choice = $state<ColorSchemeChoice>(found.ok ? found.value.choice : 'system');
	let error = $state(found.ok ? '' : found.error);

	function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const chosen = chooseColorScheme(event.currentTarget.value as ColorSchemeChoice);
		if (chosen.ok) {
			choice = chosen.value.choice;
			apply(choice);
			error = '';
		} else {
			event.currentTarget.checked = false;
			error = chosen.error;
		}
	}
</script>

<section aria-labelledby="color-scheme-heading">
	<h2 id="color-scheme-heading">Color scheme</h2>
	<p id="color-scheme-help">
		Applies straight away and stays on this device; it is not part of backups. Match device uses
		Sage light or Slate night to follow your phone or computer. The ride screen keeps its dark
		workout colors in every scheme.
	</p>
	<fieldset aria-labelledby="color-scheme-heading" aria-describedby="color-scheme-help">
		{#each OPTIONS as [value, label] (value)}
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
					{label}
				</span>
			</label>
		{/each}
	</fieldset>
	<p role="status">Color scheme: {nameOf(choice)}.</p>
	<p role="alert">{error}</p>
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
