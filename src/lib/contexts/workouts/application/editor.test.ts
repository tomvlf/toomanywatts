// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { draftDrawing, type DraftStep } from './editor';

const power = (minutes: number | undefined, from: string): DraftStep => ({
	minutes,
	kind: 'power',
	from,
	to: ''
});

describe('draftDrawing', () => {
	it('draws the complete steps and leaves out the ones still being typed', () => {
		const drafts = [power(10, '100'), power(5, ''), power(undefined, '200'), power(5, '200')];
		expect(draftDrawing('ride', drafts, 200)).toEqual({
			blocks: [
				{ seconds: 600, from: 50, to: 50, zone: 1 },
				{ seconds: 300, from: 100, to: 100, zone: 4 }
			],
			ofThreshold: true
		});
	});

	it('draws watts against the hardest step without an FTP, with no zone', () => {
		expect(draftDrawing('ride', [power(10, '100'), power(5, '200')], null)).toEqual({
			blocks: [
				{ seconds: 600, from: 50, to: 50, zone: null },
				{ seconds: 300, from: 100, to: 100, zone: null }
			],
			ofThreshold: false
		});
	});

	it('draws nothing for an empty draft', () => {
		expect(draftDrawing('run', [{ kind: 'pace', from: '4:', to: '' }], null).blocks).toEqual([]);
	});
});
