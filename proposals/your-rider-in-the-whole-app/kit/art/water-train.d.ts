// SPDX-License-Identifier: Apache-2.0
/** The worlds that can replace the label on the Train record. */
export const WATERTRAIN: Readonly<
	Record<'lake' | 'machine' | 'river', (r: number, edge: number, s: number) => string>
>;
