// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { effortLabel } from './emphasis';

it('names the effort of a library workout and the origin of a local one', () => {
	expect(effortLabel({ emphasis: 'sweetspot', source: 'library' })).toBe('Sweet spot');
	expect(effortLabel({ emphasis: null, source: 'basic' })).toBe('Basic');
	expect(effortLabel({ emphasis: null, source: 'own' })).toBe('Your workout');
});
