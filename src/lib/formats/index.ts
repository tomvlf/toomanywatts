// SPDX-License-Identifier: Apache-2.0
/**
 * @file The front door of this folder: every reader and writer of files in one place. All of them work on
 * the device itself; nothing is sent anywhere.
 */

import { parseZwo } from './zwo';
import { parseSwf, flattenSwf } from './swf';
import { zwoToSwf } from './zwo-swf';
import { parseFit, encodeFit } from './fit';
import { parseGpx, buildGpx } from './gpx';
import { parseTcx } from './tcx';
import { unzipEntries, zipEntries, readZip, writeZip } from './zip';
import { parseActivitiesCsv, readStravaZip, decodeStravaFile } from './strava';

export { parseZwo } from './zwo';
export {
	parseSwf,
	flattenSwf,
	percentOf,
	SWF_VERSION,
	SWF_LIMITS,
	type SwfWorkout,
	type SwfItem,
	type SwfStep,
	type SwfIntensity,
	type SwfValue,
	type FlatSwfStep
} from './swf';
export { zwoToSwf, type ZwoConversion } from './zwo-swf';
export {
	parseFit,
	encodeFit,
	type ParsedActivity,
	type ActivitySample,
	type ActivityLap
} from './fit';
export { parseGpx, buildGpx, type RouteDraft, type RoutePoint } from './gpx';
export { parseTcx } from './tcx';
export { unzipEntries, zipEntries, readZip, writeZip } from './zip';
export {
	parseActivitiesCsv,
	readStravaZip,
	decodeStravaFile,
	type StravaActivityRow,
	type StravaActivityFile,
	type StravaArchiveEntry
} from './strava';
export { FORMAT_LIMITS } from './limits';

/** Every codec of this folder in one frozen object. */
export const Formats = Object.freeze({
	parseZwo,
	parseSwf,
	flattenSwf,
	zwoToSwf,
	parseFit,
	encodeFit,
	parseGpx,
	parseTcx,
	buildGpx,
	unzipEntries,
	zipEntries,
	readZip,
	writeZip,
	parseActivitiesCsv,
	readStravaZip,
	decodeStravaFile
});
