// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts GPS recording, routes and importing files together.
 */

import { locationGateway } from '../contexts/devices/infrastructure/gateways/location';
import { nativeLocationGateway } from '../contexts/devices/infrastructure/gateways/location-native';
import { recorderPlugin } from '../contexts/devices/infrastructure/gateways/recorder-plugin';
import { isNative } from '../contexts/app-shell/module';
import { routeImporter } from '../contexts/outdoor/infrastructure/acl/gpx';
import { encodeTrack } from '../contexts/outdoor/infrastructure/acl/polyline';
import { stravaImporter } from '../contexts/outdoor/infrastructure/acl/strava';
import { trackProcessor } from '../contexts/outdoor/infrastructure/gateways/track-processor';
import { routeRepository } from '../contexts/outdoor/infrastructure/repositories/routes.idb';
import type { OutdoorApp } from '../contexts/outdoor/module';
import { recordStore } from '../contexts/persistence/infrastructure/database';
import { importedActivityStore } from '../contexts/persistence/infrastructure/repositories/imported-activity.idb';
import { bus, clock, tracks, loadOnce } from './shared';

/**
 * The GPS gateway for this platform: the native recorder plugin on an Android shell
 * (foreground service, screen-off tracking), the browser watch on the web.
 */
const plugin = isNative() ? recorderPlugin() : undefined;
const gateway = plugin ? nativeLocationGateway(plugin) : locationGateway;

/** Route pages and GPS sessions share one outdoor app and the cockpit's location gateway. */
export const outdoor = loadOnce<OutdoorApp>(() =>
	import('../contexts/outdoor/module').then((mod) =>
		mod.outdoor({
			gateway,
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
