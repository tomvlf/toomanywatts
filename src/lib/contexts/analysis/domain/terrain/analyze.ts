import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { ok, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';

export type TerrainInput = {
	sport: SportId;
	registry?: SportRegistry;
	points: readonly ((LatLng & { elevation?: number | null }) | null)[];
};
type Span = { start: number; end: number };
export type Terrain = { heatmap?: LatLng[]; segments?: Span[]; climbs?: Span[] };

export function analyzeTerrain(input: TerrainInput): Result<Terrain> {
	const found = getSport(input.sport, input.registry);
	if (!found.ok) return found;
	const { outdoorSensors, metrics } = found.value;
	if (!outdoorSensors.includes('gps')) return ok({});
	const heatmap: LatLng[] = [];
	const segments: Span[] = [],
		climbs: Span[] = [];
	let start = 0,
		uphill = 0;
	input.points.forEach((point, i) => {
		if (!point) {
			start = uphill = i + 1;
			return;
		}
		heatmap.push({ lat: point.lat, lng: point.lng });
		if (i === start + 1) segments.push({ start, end: i });
		else if (i > start) segments[segments.length - 1].end = i;
		const last = input.points[i - 1]?.elevation;
		if (point.elevation == null || last == null || point.elevation <= last) uphill = i;
		else if (i === uphill + 1) climbs.push({ start: uphill, end: i });
		else climbs[climbs.length - 1].end = i;
	});
	return ok({
		heatmap,
		...(metrics.includes('segments') && { segments }),
		...(metrics.includes('climbs') && { climbs })
	});
}
