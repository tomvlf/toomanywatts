// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shapes the text of an answer for the page.
 */

/** An answer as the page draws it: one large sentence and the rest in paragraphs. */
export type Answer = Readonly<{ headline: string; paragraphs: readonly string[] }>;

/** A headline longer than this reads as body text. */
export const HEADLINE_LIMIT = 90;

/**
 * Take away the marks a model writes out of habit. The page puts the text in text nodes, so
 * nothing here is about safety: a stray `**` just reads badly.
 */
function plain(line: string): string {
	return line
		.replace(/^\s{0,3}(?:#{1,6}|>)\s+/, '')
		.replace(/^\s*[-*+]\s+/, '• ')
		.replace(/\*\*(.+?)\*\*/g, '$1')
		.replace(/__(.+?)__/g, '$1')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
		.trim();
}

/** Split a finished or still growing answer into its headline and paragraphs. */
export function splitAnswer(text: string): Answer {
	const lines = text
		.split(/\n+/)
		.map(plain)
		.filter((line) => line && !/^(?:-{3,}|\*{3,}|```.*)$/.test(line));
	const [first, ...rest] = lines;
	if (!first) return { headline: '', paragraphs: [] };
	if (first.length <= HEADLINE_LIMIT) return { headline: first, paragraphs: rest };
	// One long line: its first sentence is the answer, if it is short enough.
	const end = /[.!?]\s+/.exec(first);
	const cut = end ? end.index + 1 : -1;
	return cut > 0 && cut <= HEADLINE_LIMIT
		? { headline: first.slice(0, cut), paragraphs: [first.slice(cut).trim(), ...rest] }
		: { headline: '', paragraphs: lines };
}
