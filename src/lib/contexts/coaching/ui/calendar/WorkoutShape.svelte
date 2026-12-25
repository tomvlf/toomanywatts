<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';

	/**
	 * The workout's shape on the day card: one bar per step, as wide as its duration and as
	 * high as its target, ramps drawn as trapezoids, all in the day's effort color. Decoration
	 * only — the item's words carry the workout. Hidden on short screens.
	 */
	let {
		profile,
		effort
	}: {
		profile: WorkoutProfileDto | null;
		effort: 'easy' | 'long' | 'hard' | 'other';
	} = $props();

	const bars = $derived.by(() => {
		if (!profile) return [];
		const known = profile.segments
			.flatMap((segment) => [segment.fromValue, segment.toValue])
			.filter((value): value is number => value != null && Number.isFinite(value));
		if (!known.length) return [];
		const low = Math.min(...known);
		const high = Math.max(...known);
		const span = high - low || 1;
		// A floor keeps every step visible; paces run the other way: faster stands taller.
		const height = (value: number | null) => {
			if (value == null || !Number.isFinite(value)) return 0;
			const at = profile.axis === 'pace' ? (high - value) / span : (value - low) / span;
			return 12 + 88 * Math.min(1, Math.max(0, at));
		};
		return profile.segments.map((segment) => ({
			flex: Math.max(0.001, segment.end - segment.start),
			from: height(segment.fromValue),
			to: height(segment.toValue),
			rest: segment.fromValue == null && segment.toValue == null
		}));
	});
</script>

{#if bars.length}
	<div class="shape k-{effort}" aria-hidden="true">
		{#each bars as bar, index (index)}
			<i
				class:rest={bar.rest}
				style:flex="{bar.flex} 1 0"
				style:clip-path={bar.rest
					? undefined
					: `polygon(0 100%, 0 ${100 - bar.from}%, 100% ${100 - bar.to}%, 100% 100%)`}
			></i>
		{/each}
	</div>
{/if}

<style>
	.shape {
		display: flex;
		align-items: flex-end;
		gap: 2px;
		height: 44px;
		margin-top: 0.75rem;
	}
	.shape i {
		height: 100%;
		border-radius: 3px 3px 0 0;
		background: var(--kind);
	}
	.shape i.rest {
		height: 12%;
		opacity: 0.45;
	}
	.k-easy {
		--kind: var(--color-calendar-easy);
	}
	.k-long {
		--kind: var(--color-calendar-long);
	}
	.k-hard {
		--kind: var(--color-calendar-hard);
	}
	.k-other {
		--kind: var(--color-calendar-other);
	}
	@media (max-height: 700px) {
		.shape {
			display: none;
		}
	}
	@container calendar-page (min-width: 900px) {
		.shape {
			height: 120px;
		}
	}
</style>
