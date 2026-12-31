// SPDX-License-Identifier: Apache-2.0
import { describe, it } from 'vitest';
import { exerciseCatalogs } from '$lib/ui/messages/exercise';
import { en } from './en';
import { fr } from './fr';
import { nl } from './nl';

describe('welcome messages catalog', () => {
	it('carries the same keys in every locale and renders every message in each', () => {
		exerciseCatalogs({ en, fr, nl });
	});
});
