<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
	import { messages } from '../messages';

	/** Fitness, fatigue and form from every sport together; unknown values show `--`. */
	let { form }: { form: CombinedFormDto | null } = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();

	/** A whole number with a real minus sign; "--" when unknown. */
	const whole = (value: number | null | undefined) =>
		value == null
			? '--'
			: String(Math.round(value))
					.replace(/^-(?!0$)/, '−')
					.replace(/^-0$/, '0');
</script>

<dl class="facts">
	<div>
		<dt>{m.fitness}</dt>
		<dd>{whole(form?.ctl)}</dd>
	</div>
	<div>
		<dt>{m.fatigue}</dt>
		<dd>{whole(form?.atl)}</dd>
	</div>
	<div>
		<dt>{m.form}</dt>
		<dd>{whole(form?.tsb)}</dd>
	</div>
</dl>

<style>
	.facts {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.75rem;
		margin: 0 0 0.75rem;
	}
	dt {
		color: var(--color-muted);
		font-size: 0.9375rem;
	}
	dd {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
</style>
