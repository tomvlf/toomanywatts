// SPDX-License-Identifier: Apache-2.0
// Old /workouts/[id] links redirect to /workout/[id] (D9).
import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	redirect(308, `/workout/${params.id}`);
};
