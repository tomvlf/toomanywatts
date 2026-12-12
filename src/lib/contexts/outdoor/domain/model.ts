import type { LatLng } from '$lib/shared-kernel/value-objects';
export type Track = Readonly<{ id: string; points: readonly (LatLng | null)[] }>;
export type Route = Readonly<{ id: string; path: readonly LatLng[] }>;
