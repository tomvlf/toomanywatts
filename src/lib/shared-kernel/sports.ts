// SPDX-License-Identifier: Apache-2.0
/**
 * @file The sports the app knows and what each one can do. Adding a sport starts here; the rest of the
 * app asks this list instead of checking for "ride" or "run" itself.
 */

import { err, ok, type Result } from './types';
import { getLocale, plural, type Locale } from './locale';

/** Open identifiers. Built-ins: ride, run, swim, row. */
export type SportId = string;
/** How an indoor machine can be steered for a sport. */
export type IndoorControl = 'erg' | 'resistance' | 'slope' | 'speed' | 'incline';
/** The sensors a sport can record outdoors. */
export type OutdoorSensor = 'gps' | 'hr' | 'cadence' | 'power';
/** The analyses a sport supports; the others are left out of results and views. */
export type MetricKind =
	| 'powerCurve'
	| 'paceCurve'
	| 'bestEfforts'
	| 'decoupling'
	| 'load'
	| 'eddington'
	| 'climbs'
	| 'segments';
/** Where a sport's training load fallback chain starts, or `none` when it scores no load. */
export type LoadStrategy = 'powerTSS' | 'rTSS' | 'hrTSS' | 'sTSS' | 'none';
/**
 * Common contract for the editor, live controls, workers and progress views. Keep this
 * data-only: a worker receives a structured clone, not functions or registry identity.
 */
export interface SportDescriptor {
	/** The short name saved with every activity, such as "ride". Never shown on screen. */
	readonly id: SportId;
	/** The name on screen. */
	readonly label: string;
	/** How an indoor machine can be steered in this sport. */
	readonly indoorControl: readonly IndoorControl[];
	/** The sensors that can measure this sport outside. */
	readonly outdoorSensors: readonly OutdoorSensor[];
	/** Unsupported metrics are omitted from results and views, not displayed as zero. */
	readonly metrics: readonly MetricKind[];
	/** Entry point into the load fallback chain, not necessarily the method used on a given day. */
	readonly load: LoadStrategy;
	/** Metres per second. */
	readonly autoPauseSpeed: number;
	/** The distance a pace is shown over, in metres: 1000 for min/km, 100 for a swim. Stored paces stay per km. */
	readonly paceMetres?: number;
	/** Whether this sport is done on level water, where a height in a file is only noise. */
	readonly level?: boolean;
	/** Largest believable speed in metres per second; absent when nobody knows it for this sport. */
	readonly topSpeed?: number;
	/** Whether this sport can be recorded from the app. */
	readonly records?: boolean;
	/** Whether pages other than Coach show this sport only once somebody does it. */
	readonly onceUsed?: boolean;
	/** Whether Coach may prescribe this sport. */
	readonly coached?: boolean;
	/** Primary intensity; raw speed and interval targets retain their own measurement units. */
	readonly unit: 'watts' | 'pace';
	/** Whether workout files from Zwift (.zwo) can be imported for this sport. */
	readonly acceptsZwo?: boolean;
}
/** A sport as a picker lists it: its ID and label. */
export type Sport = Readonly<Pick<SportDescriptor, 'id' | 'label'>>;
/** Every sport the app knows, by ID. */
export type SportRegistry = Readonly<Record<SportId, SportDescriptor>>;
/** The sport stored rows without one belong to. */
export const defaultSport = 'ride';

/** Only absent legacy fields default. Preserve unfamiliar IDs for backup round trips. */
export function sportId(id?: SportId): SportId {
	if (id === undefined || id === 'Ride') return defaultSport;
	if (id === 'Run') return 'run';
	if (id === 'Row' || id === 'Rowing') return 'row';
	return id === 'Swim' || id === 'Swimming' ? 'swim' : id;
}

/** Snapshot nested lists too: freezing the descriptor alone would leave caller-owned arrays live. */
function descriptor(value: SportDescriptor): SportDescriptor {
	return Object.freeze({
		...value,
		paceMetres: value.paceMetres ?? 1000,
		records: value.records ?? true,
		onceUsed: value.onceUsed ?? false,
		level: value.level ?? false,
		coached: value.coached ?? true,
		indoorControl: Object.freeze([...value.indoorControl]),
		outdoorSensors: Object.freeze([...value.outdoorSensors]),
		metrics: Object.freeze([...value.metrics])
	});
}

/** Built-ins shared by default across the browser and worker entry points. Keys match stored IDs. */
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
		paceMetres: 1000,
		topSpeed: 22,
		records: true,
		coached: true,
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
		paceMetres: 1000,
		topSpeed: 8,
		records: true,
		coached: true,
		unit: 'pace'
	}),
	swim: descriptor({
		id: 'swim',
		label: 'Swim',
		indoorControl: [],
		outdoorSensors: ['gps', 'hr'],
		metrics: ['paceCurve', 'bestEfforts', 'decoupling', 'load', 'eddington'],
		load: 'sTSS',
		autoPauseSpeed: 0.2,
		paceMetres: 100,
		level: true,
		topSpeed: 3,
		records: false,
		onceUsed: true,
		coached: true,
		unit: 'pace'
	}),
	// The rowing machine and the boat. Watts carry the training; the split per 500 m is shown beside
	// them. Nothing on a rowing machine is steered: the rower sets the pace.
	row: descriptor({
		id: 'row',
		label: 'Row',
		indoorControl: [],
		outdoorSensors: ['gps', 'hr', 'cadence', 'power'],
		metrics: ['powerCurve', 'bestEfforts', 'decoupling', 'load', 'eddington'],
		load: 'powerTSS',
		autoPauseSpeed: 0.5,
		paceMetres: 500,
		level: true,
		topSpeed: 8,
		records: true,
		onceUsed: true,
		coached: true,
		unit: 'watts'
	})
});

/** Compose once, then pass the same serializable registry to workers and application services. */
export function registerSports(...additional: SportDescriptor[]): Result<SportRegistry> {
	// Extend a private copy so failed registration cannot partially change any running session.
	const registry = new Map(Object.entries(SPORTS));
	for (const entry of additional) {
		if (!entry.id.trim() || entry.id.trim() !== entry.id || !entry.label.trim())
			return err('A sport needs an ID and label.');
		if (registry.has(sportId(entry.id))) return err(`Duplicate sport: ${entry.id}`);
		if (!Number.isFinite(entry.autoPauseSpeed) || entry.autoPauseSpeed < 0)
			return err(`Invalid auto-pause speed for ${entry.id}.`);
		if (
			entry.paceMetres !== undefined &&
			(!Number.isFinite(entry.paceMetres) || entry.paceMetres <= 0)
		)
			return err(`Invalid pace distance for ${entry.id}.`);
		if (entry.topSpeed !== undefined && (!Number.isFinite(entry.topSpeed) || entry.topSpeed < 0))
			return err(`Invalid top speed for ${entry.id}.`);
		registry.set(entry.id, descriptor(entry));
	}
	return ok(Object.freeze(Object.fromEntries(registry)));
}

/**
 * Resolve a stored selection before executing sport-specific behavior. IDs from newer
 * backups can be preserved without executing them under another sport's rules.
 */
export function getSport(id: SportId, registry: SportRegistry = SPORTS): Result<SportDescriptor> {
	const key = sportId(id);
	return Object.hasOwn(registry, key) && registry[key].id === key
		? ok(registry[key])
		: err(`Unsupported sport: ${id}`);
}

/**
 * The sports a page offers: riding and running always, and a sport such as swimming or rowing only once
 * it is used. So somebody who never swims sees no swimming.
 */
export function offeredSports(
	used: Iterable<SportId>,
	registry: SportRegistry = SPORTS
): SportDescriptor[] {
	const known = new Set([...used].map(sportId));
	return Object.values(registry).filter(({ id, onceUsed }) => !onceUsed || known.has(id));
}

/**
 * The metres this sport writes its speed over as a pace, such as the split per 500 m of a row; null
 * for a sport that shows kilometres an hour.
 */
export const paceShownOver = (
	sport: Pick<SportDescriptor, 'unit' | 'paceMetres'>
): number | null => {
	const metres = sport.paceMetres ?? 1000;
	return sport.unit === 'pace' || metres !== 1000 ? metres : null;
};

/** Whether effort in this sport is measured in watts, so that it has an FTP. */
export function measuredInWatts(id: SportId, registry: SportRegistry = SPORTS): boolean {
	const found = getSport(id, registry);
	return found.ok && found.value.unit === 'watts';
}

/** The on-screen names of the built-in sports, per locale. */
const SPORT_NAMES: Record<Locale, Record<string, string>> = {
	en: { ride: 'Ride', run: 'Run', swim: 'Swim', row: 'Row' },
	fr: { ride: 'Vélo', run: 'Course à pied', swim: 'Natation', row: 'Aviron' },
	nl: { ride: 'Fietsrit', run: 'Loop', swim: 'Zwemmen', row: 'Roeien' }
};

/**
 * The name a sport shows on screen in the active locale. Sports without their own word in a
 * locale (custom registrations) keep the registry label, so a name is never missing.
 */
export function sportName(id: SportId, label: string, locale: Locale = getLocale()): string {
	return SPORT_NAMES[locale][sportId(id)] ?? label;
}

const SPORT_NOUNS: Record<Locale, Record<string, { one: string; other: string }>> = {
	en: {
		ride: { one: 'ride', other: 'rides' },
		run: { one: 'run', other: 'runs' },
		swim: { one: 'swim', other: 'swims' },
		row: { one: 'row', other: 'rows' }
	},
	fr: {
		ride: { one: 'sortie', other: 'sorties' },
		run: { one: 'course à pied', other: 'courses à pied' },
		swim: { one: 'séance de natation', other: 'séances de natation' },
		row: { one: 'séance d’aviron', other: 'séances d’aviron' }
	},
	nl: {
		ride: { one: 'rit', other: 'ritten' },
		run: { one: 'loop', other: 'looptrainingen' },
		swim: { one: 'zwemtraining', other: 'zwemtrainingen' },
		row: { one: 'roeitraining', other: 'roeitrainingen' }
	}
};

/** Whether a sport has a noun of its own in every language. */
export const hasNoun = (id: SportId): boolean => Object.hasOwn(SPORT_NOUNS.en, id);

/** Return the localized singular or plural noun for a number of activities in this sport. */
export function sportNoun(
	id: SportId,
	label: string,
	count = 1,
	locale: Locale = getLocale()
): string {
	const forms = SPORT_NOUNS[locale][sportId(id)];
	return forms ? plural(locale, count, forms) : count === 1 ? label : `${label}s`;
}
