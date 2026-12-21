// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { buildPrompt } from './prompt';

it('includes only explicit sport context', () => {
	expect(buildPrompt('Why?', [])).toEqual(ok('Why?'));
	const prompt = buildPrompt('Why?', ['run', 'ride', 'run']);
	expect(prompt.ok && prompt.value).toContain('Run (min/km), Ride (W)');
	expect(buildPrompt('Why?', ['unknown']).ok).toBe(false);
	expect(buildPrompt('é'.repeat(8192), ['run']).ok).toBe(true);
});
