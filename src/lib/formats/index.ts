// SPDX-License-Identifier: Apache-2.0
import { parseZwo } from './zwo';
import { parseSwf, flattenSwf } from './swf';
import { zwoToSwf } from './zwo-swf';
import { parseFit, encodeFit } from './fit';
import { parseGpx, buildGpx } from './gpx';
import { unzipEntries, zipEntries, readZip, writeZip } from './zip';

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
export { unzipEntries, zipEntries, readZip, writeZip } from './zip';
export { FORMAT_LIMITS } from './limits';

export const Formats = Object.freeze({
	parseZwo,
	parseSwf,
	flattenSwf,
	zwoToSwf,
	parseFit,
	encodeFit,
	parseGpx,
	buildGpx,
	unzipEntries,
	zipEntries,
	readZip,
	writeZip
});
