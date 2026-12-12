import { it, expect } from 'vitest';
import { scriptedGateway } from '../../domain/ports';
import { err, ok } from '$lib/shared-kernel/types';
import { SendMessage } from './SendMessage';
it('preserves partial replies and reports interruption', async () => {
	const send = SendMessage(scriptedGateway([ok('First'), err('Unavailable offline.')]));
	const parts = [];
	for await (const part of send('My workout?')) parts.push(part);
	expect(parts).toEqual([
		{ ok: true, value: 'First' },
		{ ok: false, error: 'Unavailable offline.' }
	]);
});
