// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers what the reader looks at on the page of an activity.
 */

import type { TimeSpan } from '../../application/queries/activity-streams';

/** A named part of the activity that a tap can select. */
export type Pickable = Readonly<{ id: string; name: string; span: TimeSpan | null }>;

/**
 * What the whole page is looking at: one moment under the finger and one selected span. The
 * map, the chart, the readout and the lists all follow this one state, so they always agree.
 */
export class SheetFocus {
	/** Seconds of the session clock under the pointer or the arrow keys. */
	cursor = $state<number | null>(null);
	/** The chosen part; null when none is. */
	range = $state.raw<TimeSpan | null>(null);
	/** The row, climb or effort the span came from; null for a span dragged by hand. */
	picked = $state.raw<Readonly<{ id: string; name: string }> | null>(null);
	/** First end of a span chosen from the keyboard, waiting for the second. */
	mark = $state<number | null>(null);
	/** Tells how long the activity is, in seconds. */
	readonly #duration: () => number;

	constructor(duration: () => number) {
		this.#duration = duration;
	}

	/** Look at one moment; null lets go. */
	point(second: number | null) {
		this.cursor =
			second === null ? null : Math.min(this.#duration() - 1, Math.max(0, Math.round(second)));
	}

	/** Select a span; one that covers the whole activity selects nothing. */
	select(from: number, to: number, item: Pickable | null = null) {
		const start = Math.max(0, Math.min(from, to));
		const end = Math.min(this.#duration(), Math.max(from, to));
		this.mark = null;
		if (start <= 0 && end >= this.#duration()) return this.clear();
		this.range = { from: start, to: end };
		this.picked = item && { id: item.id, name: item.name };
	}

	/** Select a named part, or let go of it when it is already selected. */
	toggle(item: Pickable) {
		if (this.picked?.id === item.id || !item.span) return this.clear();
		this.select(item.span.from, item.span.to, item);
	}

	/** Mark one end of a span at the cursor, then the other; the page then reads the span. */
	markHere() {
		const at = this.cursor ?? 0;
		if (this.mark === null) {
			this.mark = at;
			return;
		}
		this.select(Math.min(this.mark, at), Math.max(this.mark, at) + 1);
		this.cursor = null;
	}

	/** Lets go of the chosen part. */
	clear() {
		this.range = null;
		this.picked = null;
		this.mark = null;
	}
}
