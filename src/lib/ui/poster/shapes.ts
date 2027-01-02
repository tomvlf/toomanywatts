// SPDX-License-Identifier: Apache-2.0

/** Two small helpers for drawings that are painted with the `--poster-*` colors of base.css. */

/** A poster color: the base.css token `--poster-<paint>`. */
export type Paint = string;

/** The CSS value of a paint; an absent one paints nothing. */
export const paint = (name?: Paint): string => (name ? `var(--poster-${name})` : 'none');

/** One decimal is below a device pixel at every size these are drawn. */
export const n = (value: number): string => String(Math.round(value * 10) / 10);
