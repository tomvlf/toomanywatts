// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { addBackgroundFailure, MAX_BACKGROUND_FAILURES } from './background-failures';

it('keeps each distinct cause once, newest last', () => {
	let shown = addBackgroundFailure([], 'Cannot estimate FTP: busy');
	shown = addBackgroundFailure(shown, 'Coaching replan failed: no plan');
	shown = addBackgroundFailure(shown, 'Cannot estimate FTP: busy');
	expect(shown).toEqual(['Coaching replan failed: no plan', 'Cannot estimate FTP: busy']);
});

it('drops the oldest causes beyond the cap', () => {
	let shown: string[] = [];
	for (let i = 0; i < MAX_BACKGROUND_FAILURES + 2; i++) shown = addBackgroundFailure(shown, `${i}`);
	expect(shown).toEqual(['2', '3', '4']);
});
