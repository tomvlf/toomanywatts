// SPDX-License-Identifier: Apache-2.0
import type { Brush } from './paint.js';

/** The bottle of the Time machine. */
export const FLASK: Readonly<{
	/** A bottle `high` pixels high with its foot on [x, y]; `full` is from 0 to 1. */
	paint: (ctx: Brush, x: number, y: number, high: number, full: number) => void;
}>;
