// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { scriptedGateway } from '../../domain/ports';
import { err, ok } from '$lib/shared-kernel/types';
import { buildPrompt, SendMessage } from './SendMessage';
it('preserves partial replies and reports interruption', async () => {
	const send = SendMessage(scriptedGateway([ok('First'), err('Unavailable offline.')]));
	const parts = [];
	for await (const part of send('My workout?')) parts.push(part);
	expect(parts).toEqual([
		{ ok: true, value: 'First' },
		{ ok: false, error: 'Unavailable offline.' }
	]);
});
it('includes only explicit sport context and counts it toward the UTF-8 limit', () => {
	expect(buildPrompt('Why?', [])).toEqual(ok('Why?'));
	const prompt = buildPrompt('Why?', ['run', 'ride', 'run']);
	expect(prompt.ok && prompt.value).toContain('Run (min/km), Ride (W)');
	expect(buildPrompt('Why?', ['unknown']).ok).toBe(false);
	expect(buildPrompt('é'.repeat(8192), []).ok).toBe(true);
	expect(buildPrompt('é'.repeat(8192), ['run']).ok).toBe(false);
});
