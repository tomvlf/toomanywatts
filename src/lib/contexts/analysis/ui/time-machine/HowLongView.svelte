<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// How long: two hills replace the zone bands. Across is time and up is output, both
	// logarithmic; today's hill is orange, the other day's wine, and the lower one stands in
	// front. A dotted line lies across both at the chosen effort, and each badge stands where the
	// line meets its hill, with the time in a pill. The vertical slider is named "Effort", and
	// the line lies exactly under the finger. Ported from docs/prototypes/time-machine/tm.js.
	import { n } from '$lib/ui/poster/shapes';
	import { formatClock } from '$lib/shared-kernel/units';
	import {
		holdTime,
		outputFor,
		type EffortScale,
		type Hold,
		type Side,
		type SportPast
	} from '../../application/queries/time-machine';
	import type { SportId } from '$lib/shared-kernel/sports';
	import Badge from './Badge.svelte';
	import { effortBand, hillPath, hillScale } from './hills';
	import { dune } from './sunny';
	import { keyStep } from './slider';
	import { bandName, holdText } from './words';

	let {
		low,
		sport,
		unit,
		now,
		then,
		scale,
		step,
		last,
		than,
		onStep,
		onEffort,
		onRelease
	}: {
		/** The height under the words on the picture. */
		low: number;
		/** The chosen sport. */
		sport: SportId;
		/** Whether the sport is measured by power or by pace. */
		unit: SportPast['unit'];
		/** What the athlete can do today. */
		now: Side;
		/** What the athlete could do on the other day. */
		then: Side;
		/** Today's zones; null without a threshold today. */
		scale: EffortScale | null;
		/** Where the hand is, from 0 to `last`. */
		step: number;
		/** The number of the highest step. */
		last: number;
		/** The other day in a sentence: "a year ago" or "4 Feb". */
		than: string;
		/** Called when the hand moves. */
		onStep: (step: number) => void;
		/** The effort and its zone, for the page's words. */
		onEffort: (effort: { output: number; band: number } | null) => void;
		/** The pointer was released: the page may announce the words now. */
		onRelease: () => void;
	} = $props();

	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** How much larger everything is on a wide screen. */
	const u = $derived(w > 700 ? 1.7 : 1);
	/** The height of the whole picture, in pixels. */
	const artH = $derived(low + h);
	/** Where time and effort go in the picture; null without a threshold. */
	const hills = $derived(
		w > 0 && h > 0 && now.curve ? hillScale(now.curve, unit, w, artH, low, u) : null
	);
	/** Where the hand is, from 0 to 1. */
	const share = $derived(last > 0 ? step / last : 0);
	/** The chosen effort: watts, or metres per second. */
	const effort = $derived(hills ? hills.effortAt(share) : null);
	/** The zone of the chosen effort. */
	const band = $derived(effort !== null && scale ? effortBand(scale, effort) : 0);
	/** How high the dotted line lies. */
	const level = $derived(effort !== null && hills ? hills.y(effort) : 0);
	/** How long today's effort lasts. */
	const nowHold = $derived(now.curve && effort !== null ? holdTime(now.curve, effort) : null);
	/** How long it lasted on the other day. */
	const thenHold = $derived(then.curve && effort !== null ? holdTime(then.curve, effort) : null);

	$effect(() => {
		onEffort(effort !== null && scale ? { output: effort, band } : null);
	});

	/** The lower hill stands in front. */
	const order = $derived.by((): readonly ('now' | 'then')[] => {
		if (!now.curve || !then.curve) return ['now', 'then'];
		const [a, b] = [outputFor(now.curve, 1200), outputFor(then.curve, 1200)];
		return b !== null && a !== null && b > a ? ['then', 'now'] : ['now', 'then'];
	});
	/** What someone can do: today or the other day. */
	const curveOf = (who: 'now' | 'then') => (who === 'now' ? now.curve : then.curve);
	/** How long someone holds the effort. */
	const holdOf = (who: 'now' | 'then') => (who === 'now' ? nowHold : thenHold);

	/** The radius of a badge, in pixels. */
	const r = $derived(15 * Math.min(u, 1.4));
	/** A badge stays whole at both ends of the picture. */
	const put = (seconds: number) =>
		hills ? Math.min(w - r - 4, Math.max(r + 4, hills.x(seconds))) : 0;
	/** Where the dotted line ends. */
	const lineTo = $derived.by(() => {
		if (!hills) return 0;
		const ends = [nowHold, thenHold]
			.filter((hold): hold is Hold => hold !== null)
			.map((hold) => put(hold.seconds));
		return ends.length ? Math.max(...ends) : 0;
	});

	/** The time marks under the floor: 1 min, 5 min, 20 min and 1 h for a ride. */
	const marks = $derived.by((): readonly (readonly [number, string])[] =>
		unit === 'watts'
			? [
					[60, '1 min'],
					[300, '5 min'],
					[1200, '20 min'],
					[3600, '1 h']
				]
			: [
					[300, '5 min'],
					[1200, '20 min'],
					[3600, '1 h']
				]
	);

	/** The picture in one sentence, for people who hear the page. */
	const spoken = $derived.by(() => {
		if (effort === null || !hills) return '';
		const text = unit === 'watts' ? `${Math.round(effort)} W` : `${formatClock(1000 / effort)} /km`;
		return `${text}, ${bandName(band).toLowerCase()}. Today ${holdText(nowHold)}, ${than} ${holdText(thenHold)}`;
	});

	/** Goes to the effort under the finger. */
	function move(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (!hills) return;
		const box = event.currentTarget.getBoundingClientRect();
		// The pointer's height, in the picture's coordinates, through the inverse of the scale:
		// the dotted line then lies exactly under the finger.
		const output = hills.outputAt(event.clientY - box.top + low);
		const next = Math.round(Math.min(1, Math.max(0, hills.shareAt(output))) * last);
		onStep(next);
	}
	/** Begins sliding. */
	function pointerdown(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		move(event);
	}
	/** Lets the keyboard choose an effort. */
	function keydown(event: KeyboardEvent) {
		const next = keyStep(event.key, step, last);
		if (next === null) return;
		event.preventDefault();
		onStep(next);
	}
</script>

<div class="hills" bind:clientWidth={w} bind:clientHeight={h}>
	{#if hills && scale && effort !== null}
		<svg class="scene" viewBox="0 0 {w} {artH}" aria-hidden="true">
			<rect width={w} height={artH} fill="var(--time-sky)" />
			<circle cx={w * 0.78} cy={low + 26 * u} r={36 * u} fill="var(--time-sun)" />
			<path
				d={dune(w, artH, hills.foot - (hills.foot - hills.low) * 0.3, 60 * u, 3.2)}
				fill="var(--time-far)"
			/>
			{#each order as who (who)}
				{@const curve = curveOf(who)}
				{#if curve}
					<path d={hillPath(curve, hills)} fill="var(--time-{who === 'now' ? 'near' : 'wine'})" />
				{/if}
			{/each}
			<rect y={hills.foot} width={w} height={artH - hills.foot} fill="var(--time-shade)" />
			<path
				d="M0 {n(level)}H{n(lineTo)}"
				stroke="var(--time-road)"
				stroke-width={3 * Math.min(u, 1.3)}
				stroke-dasharray="1 {8 * Math.min(u, 1.3)}"
				stroke-linecap="round"
			/>
			{#each marks as [seconds, name] (seconds)}
				<text
					x={n(hills.x(seconds))}
					y={n(hills.foot + 22 * u)}
					fill="var(--time-road)"
					text-anchor="middle"
					font-size={n(14 * Math.min(u, 1.25))}
					font-weight="600"
				>
					{name}
				</text>
			{/each}
			{#each ['then', 'now'] as who (who)}
				{@const hold = holdOf(who as 'now' | 'then')}
				{#if hold}
					<Badge
						who={who as 'now' | 'then'}
						{sport}
						x={put(hold.seconds)}
						y={level}
						r={who === 'now' ? r : r * 0.9}
					/>
				{/if}
			{/each}
		</svg>
		<div
			class="grip"
			role="slider"
			tabindex="0"
			aria-label="Effort"
			aria-orientation="vertical"
			aria-valuemin={0}
			aria-valuemax={last}
			aria-valuenow={step}
			aria-valuetext={spoken}
			style:top="{low}px"
			onkeydown={keydown}
			onpointerdown={pointerdown}
			onpointerup={onRelease}
			onpointermove={(event) => event.buttons & 1 && move(event)}
		></div>
		{#if nowHold}
			<span
				class="pin now"
				aria-hidden="true"
				style:left="{Math.min(w - 50, Math.max(50, put(nowHold.seconds)))}px"
				style:top="{n(level + r + 8)}px"
			>
				{holdText(nowHold)}
			</span>
		{/if}
		{#if thenHold}
			<span
				class="pin then"
				aria-hidden="true"
				style:left="{Math.min(w - 50, Math.max(50, put(thenHold.seconds)))}px"
				style:top="{n(level - r - 38)}px"
			>
				{holdText(thenHold)}
			</span>
		{/if}
	{/if}
</div>

<style>
	.hills {
		position: static;
		flex: 1;
		min-height: 240px;
	}
	.scene {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.grip {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		cursor: ns-resize;
		touch-action: none;
		user-select: none;
	}
	.grip:focus-visible {
		outline: 3px solid var(--time-ink);
		outline-offset: -4px;
	}
	.pin {
		position: absolute;
		translate: -50% 0;
		padding: 0 0.7rem;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--time-ink);
		font-weight: 700;
		line-height: 30px;
		white-space: nowrap;
		pointer-events: none;
	}
	.pin.then {
		background: var(--time-ink);
		color: var(--poster-paper);
	}
</style>
