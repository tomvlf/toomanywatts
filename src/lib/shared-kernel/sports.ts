import { err, ok, type Result } from './types';

/** Open identifiers. Built-ins: ride, run. */
export type SportId = string;
export type IndoorControl = 'erg' | 'resistance' | 'slope' | 'speed' | 'incline';
export type OutdoorSensor = 'gps' | 'hr' | 'cadence' | 'power';
export type MetricKind =
	| 'powerCurve'
	| 'paceCurve'
	| 'bestEfforts'
	| 'decoupling'
	| 'load'
	| 'eddington'
	| 'climbs'
	| 'segments';
export type LoadStrategy = 'powerTSS' | 'rTSS' | 'hrTSS' | 'sTSS' | 'none';
export interface SportDescriptor {
	readonly id: SportId;
	readonly label: string;
	readonly indoorControl: readonly IndoorControl[];
	readonly outdoorSensors: readonly OutdoorSensor[];
	readonly metrics: readonly MetricKind[];
	readonly load: LoadStrategy;
	/** Metres per second. */
	readonly autoPauseSpeed: number;
	readonly unit: 'watts' | 'pace';
	readonly acceptsZwo?: boolean;
}
export type Sport = Readonly<Pick<SportDescriptor, 'id' | 'label'>>;
export type SportRegistry = Readonly<Record<SportId, SportDescriptor>>;
export const defaultSport = 'ride';

/** Only absent legacy fields default. Preserve unfamiliar IDs for backup round trips. */
export function sportId(id?: SportId): SportId {
	if (id === undefined || id === 'Ride') return defaultSport;
	return id === 'Run' ? 'run' : id;
}

function descriptor(value: SportDescriptor): SportDescriptor {
	return Object.freeze({
		...value,
		indoorControl: Object.freeze([...value.indoorControl]),
		outdoorSensors: Object.freeze([...value.outdoorSensors]),
		metrics: Object.freeze([...value.metrics])
	});
}

export const SPORTS: SportRegistry = Object.freeze({
	ride: descriptor({
		id: 'ride',
		label: 'Ride',
		acceptsZwo: true,
		indoorControl: ['erg', 'resistance', 'slope'],
		outdoorSensors: ['gps', 'hr', 'cadence', 'power'],
		metrics: ['powerCurve', 'bestEfforts', 'decoupling', 'load', 'eddington', 'climbs', 'segments'],
		load: 'powerTSS',
		autoPauseSpeed: 1,
		unit: 'watts'
	}),
	run: descriptor({
		id: 'run',
		label: 'Run',
		indoorControl: ['speed', 'incline'],
		outdoorSensors: ['gps', 'hr', 'cadence'],
		metrics: ['paceCurve', 'bestEfforts', 'decoupling', 'load', 'eddington'],
		load: 'rTSS',
		autoPauseSpeed: 0.5,
		unit: 'pace'
	})
});

/** Compose once, then pass the same serializable registry to workers and application services. */
export function registerSports(...additional: SportDescriptor[]): Result<SportRegistry> {
	const registry = new Map(Object.entries(SPORTS));
	for (const entry of additional) {
		if (!entry.id.trim() || entry.id.trim() !== entry.id || !entry.label.trim())
			return err('A sport needs an ID and label.');
		if (registry.has(sportId(entry.id))) return err(`Duplicate sport: ${entry.id}`);
		if (!Number.isFinite(entry.autoPauseSpeed) || entry.autoPauseSpeed < 0)
			return err(`Invalid auto-pause speed for ${entry.id}.`);
		registry.set(entry.id, descriptor(entry));
	}
	return ok(Object.freeze(Object.fromEntries(registry)));
}

export function getSport(id: SportId, registry: SportRegistry = SPORTS): Result<SportDescriptor> {
	const key = sportId(id);
	return Object.hasOwn(registry, key) && registry[key].id === key
		? ok(registry[key])
		: err(`Unsupported sport: ${id}`);
}
