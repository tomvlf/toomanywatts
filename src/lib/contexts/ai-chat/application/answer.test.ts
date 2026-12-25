// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { splitAnswer } from './answer';

it('takes the first short line as the headline', () => {
	expect(splitAnswer('Ride easy today.\n\nYour form is low.\nIt comes back.')).toEqual({
		headline: 'Ride easy today.',
		paragraphs: ['Your form is low.', 'It comes back.']
	});
	expect(splitAnswer('')).toEqual({ headline: '', paragraphs: [] });
});

it('takes the first sentence when everything stands on one line', () => {
	const rest = 'Your form is low, and that is normal in a week with this much time on the bike.';
	expect(splitAnswer(`Ride easy today. ${rest}`)).toEqual({
		headline: 'Ride easy today.',
		paragraphs: [rest]
	});
});

it('leaves a long first sentence as text', () => {
	const long = `${'word '.repeat(30)}end.`;
	expect(splitAnswer(`${long} More.`)).toEqual({
		headline: '',
		paragraphs: [`${long} More.`]
	});
});

it('removes the marks a model writes out of habit, and leaves HTML as text', () => {
	expect(
		splitAnswer('## **Yes**, a `bit`.\n---\n- one\n* two\n[site](https://x.example) <b>hi</b>')
	).toEqual({ headline: 'Yes, a bit.', paragraphs: ['• one', '• two', 'site <b>hi</b>'] });
});
