// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import { exerciseCatalogs } from '$lib/ui/messages/exercise';
import { catalogs, messages } from './index';

afterEach(() => setLocale('en'));

describe('messages catalog', () => {
	it('carries the same keys in every locale and renders every message in each', () => {
		exerciseCatalogs(catalogs);
	});

	it('answers the active locale through messages()', () => {
		for (const locale of ['en', 'fr', 'nl'] as const) {
			setLocale(locale);
			expect(messages()).toBe(catalogs[locale]);
		}
	});
});
