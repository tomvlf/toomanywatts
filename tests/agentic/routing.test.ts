// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { routes, route } from '../../scripts/agent-route.mjs';
import { contexts } from './files';
it('routes each context and specialized task', () => {
	expect(Object.keys(routes)).toEqual(contexts.sort());
	for (const name of contexts) expect(route(name)).toContain(name);
	expect(route('import ZWO workout')[0]).toBe('workouts');
	expect(route('track GPS')[0]).toBe('outdoor');
});
