<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import type { ClimbDetailDto } from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import { categoryColor, km, metres, percent } from '$lib/contexts/analysis/ui/climbs/palette';

	/**
	 * Climb detail entry point: resolves the local climb now so overview markers have a
	 * stable destination; the profile, steepest windows and attempts are completed in
	 * the following detail steps.
	 */
	let detail = $state<Result<ClimbDetailDto | null> | null>(null);
	let id = $derived(page.params.id ?? '');

	$effect(() => {
		void id;
		let active = true;
		detail = null;
		void (async () => {
			const app = await application();
			const found = await app.getClimb(id);
			if (active) detail = found;
		})();
		return () => {
			active = false;
		};
	});
</script>

<a href={resolve('/climbs')}>Climbs</a>
{#if detail === null}
	<p role="status">Opening climb...</p>
{:else if !detail.ok}
	<p role="alert">Couldn't open the climb. {detail.error}</p>
{:else if !detail.value}
	<p role="alert">This climb is not on this device.</p>
{:else}
	<h1>{detail.value.name}</h1>
	<dl class="training-stats" aria-label="Climb summary">
		<div>
			<dt>Distance</dt>
			<dd>{km(detail.value.climb.lengthM)}</dd>
		</div>
		<div>
			<dt>Gain</dt>
			<dd>{metres(detail.value.climb.gain)}</dd>
		</div>
		<div>
			<dt>Average grade</dt>
			<dd>{percent(detail.value.climb.avgGrade)}</dd>
		</div>
		<div>
			<dt>Category</dt>
			<dd>
				{#if detail.value.climb.category}
					<span
						class="badge"
						style="background: {categoryColor(detail.value.climb.category)}"
					>
						{detail.value.climb.category}
					</span>
				{:else}
					<span class="badge none">Uncategorized</span>
				{/if}
			</dd>
		</div>
	</dl>
	<p role="status">Detailed profile and attempt history follow next.</p>
{/if}

<style>
	.badge {
		display: inline-block;
		color: white;
		padding: 0.2rem 0.45rem;
		border-radius: 0.4rem;
	}
	.badge.none {
		background: #6b7280;
	}
</style>
