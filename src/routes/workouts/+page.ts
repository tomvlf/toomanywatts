// SPDX-License-Identifier: Apache-2.0
// Old /workouts links redirect to /library (D9).
import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = () => {
	redirect(308, '/library');
};
