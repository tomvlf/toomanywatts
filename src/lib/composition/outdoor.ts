// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts GPS recording, routes and importing files together.
 */

import { locationGateway } from '../contexts/devices/infrastructure/gateways/location';
import { routeImporter } from '../contexts/outdoor/infrastructure/acl/gpx';
import { encodeTrack } from '../contexts/outdoor/infrastructure/acl/polyline';
import { stravaImporter } from '../contexts/outdoor/infrastructure/acl/strava';
import { trackProcessor } from '../contexts/outdoor/infrastructure/gateways/track-processor';
import { routeRepository } from '../contexts/outdoor/infrastructure/repositories/routes.idb';
import type { OutdoorApp } from '../contexts/outdoor/module';
import { recordStore } from '../contexts/persistence/infrastructure/database';
import { importedActivityStore } from '../contexts/persistence/infrastructure/repositories/imported-activity.idb';
import { bus, clock, tracks, loadOnce } from './shared';

/** Route pages and GPS sessions share one outdoor app and the cockpit's location gateway. */
export const outdoor = loadOnce<OutdoorApp>(() =>
	import('../contexts/outdoor/module').then((mod) =>
		mod.outdoor({
			gateway: locationGateway,
			processor: trackProcessor(),
			tracks,
			routes: routeRepository(recordStore('outdoor.routes')),
			importer: routeImporter(),
			strava: stravaImporter(),
			store: importedActivityStore(encodeTrack),
			newId: () => crypto.randomUUID(),
			bus,
			clock
		})
	)
);
