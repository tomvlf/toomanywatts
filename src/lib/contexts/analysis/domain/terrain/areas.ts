// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells in which area a climb is.
 */

import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** A riding area a climb belongs to, as the place buttons on the climbs page name it. */
export type Area = Readonly<{ id: string; name: string }>;

/** A rectangle on the map, in degrees. */
type Box = readonly [south: number, west: number, north: number, east: number];

/**
 * Areas as boxes in degrees. The first box that holds a climb's top wins, so a small area stands
 * before the larger one around it. Rough on purpose: an area is a place to look, not a border.
 */
const AREAS: readonly (Area & Readonly<{ boxes: readonly Box[] }>)[] = [
	{ id: 'flanders', name: 'Flemish Ardennes', boxes: [[50.68, 3.3, 51.0, 4.15]] },
	{ id: 'west-flanders', name: 'West Flanders', boxes: [[50.68, 2.5, 51.25, 3.35]] },
	{ id: 'hageland', name: 'Brabant and Hageland', boxes: [[50.745, 4.15, 51.1, 5.15]] },
	{ id: 'haspengouw', name: 'Haspengouw', boxes: [[50.745, 5.15, 51.02, 5.55]] },
	{ id: 'limburg', name: 'Limburg', boxes: [[50.745, 5.55, 51.15, 6.13]] },
	{ id: 'ardennes', name: 'Ardennes', boxes: [[49.4, 4.2, 50.745, 6.26]] },
	{ id: 'eifel', name: 'Eifel', boxes: [[49.8, 6.0, 50.95, 7.5]] },
	{ id: 'nijmegen', name: 'Nijmegen', boxes: [[51.68, 5.7, 51.9, 6.15]] },
	{
		id: 'veluwe',
		name: 'Veluwe',
		boxes: [
			[51.9, 5.58, 52.56, 6.12],
			[51.8, 6.12, 51.95, 6.35]
		]
	},
	{ id: 'utrecht', name: 'Utrecht Hills', boxes: [[51.93, 5.0, 52.35, 5.58]] },
	{ id: 'overijssel', name: 'Overijssel', boxes: [[52.1, 6.12, 52.7, 7.1]] },
	{ id: 'north-limburg', name: 'North Limburg', boxes: [[51.15, 6.0, 51.5, 6.4]] },
	{ id: 'drenthe', name: 'Drenthe', boxes: [[52.7, 6.2, 53.1, 7.1]] },
	{ id: 'holland', name: 'Holland', boxes: [[51.3, 4.1, 53.4, 5.1]] },
	{ id: 'vosges', name: 'Vosges', boxes: [[47.58, 6.4, 49.0, 7.52]] },
	{ id: 'black-forest', name: 'Black Forest', boxes: [[47.5, 7.52, 49.0, 9.0]] },
	{
		id: 'jura',
		name: 'Jura',
		boxes: [
			[45.75, 5.2, 47.58, 6.12],
			[46.3, 6.12, 47.58, 7.6]
		]
	},
	{ id: 'pyrenees', name: 'Pyrenees', boxes: [[42.1, -1.75, 43.4, 3.2]] },
	{ id: 'basque', name: 'Basque Country', boxes: [[42.4, -3.45, 43.6, -1.3]] },
	{ id: 'asturias', name: 'Asturias and Cantabria', boxes: [[42.75, -7.1, 43.75, -3.45]] },
	{ id: 'galicia', name: 'Galicia', boxes: [[41.8, -9.4, 43.85, -6.7]] },
	{ id: 'catalonia', name: 'Catalonia', boxes: [[40.5, 0.2, 42.1, 3.4]] },
	{ id: 'mallorca', name: 'Mallorca', boxes: [[38.6, 1.1, 40.2, 4.4]] },
	{ id: 'canaries', name: 'Canary Islands', boxes: [[27.4, -18.4, 29.5, -13.2]] },
	{ id: 'andalusia', name: 'Andalusia', boxes: [[35.9, -7.6, 38.3, -1.6]] },
	{ id: 'valencia', name: 'Valencia', boxes: [[37.6, -1.6, 40.8, 0.6]] },
	{ id: 'central-spain', name: 'Central Spain', boxes: [[38.3, -7.4, 42.75, -1.1]] },
	{ id: 'corsica', name: 'Corsica', boxes: [[41.3, 8.4, 43.1, 9.7]] },
	{ id: 'sardinia', name: 'Sardinia', boxes: [[38.8, 8.0, 41.3, 9.9]] },
	{ id: 'sicily', name: 'Sicily', boxes: [[36.5, 12.3, 38.35, 15.7]] },
	{ id: 'massif-central', name: 'Massif Central', boxes: [[43.3, 1.3, 46.6, 4.9]] },
	{
		id: 'french-alps',
		name: 'French Alps',
		boxes: [
			[43.4, 4.9, 44.2, 7.55],
			[44.2, 4.9, 46.45, 7.02]
		]
	},
	{ id: 'piedmont', name: 'Piedmont and Aosta', boxes: [[44.2, 7.02, 46.55, 8.55]] },
	{ id: 'dolomites', name: 'Dolomites', boxes: [[45.5, 11.25, 47.1, 12.65]] },
	{ id: 'friuli', name: 'Friuli', boxes: [[45.55, 12.65, 46.75, 13.95]] },
	{ id: 'lombardy', name: 'Lombardy and Trentino', boxes: [[45.35, 8.55, 47.0, 11.25]] },
	{ id: 'apennines', name: 'Apennines', boxes: [[42.0, 7.5, 45.35, 14.0]] },
	{ id: 'southern-italy', name: 'Southern Italy', boxes: [[37.8, 13.4, 42.6, 18.6]] },
	{ id: 'sudetes', name: 'Sudetes', boxes: [[50.0, 14.6, 51.3, 17.8]] },
	{ id: 'carpathians', name: 'Carpathians', boxes: [[48.9, 17.8, 50.1, 23.0]] }
];

/** The names that differ in French and Dutch; every other area keeps its name. */
const NAMES: Partial<Record<Locale, Readonly<Record<string, string>>>> = {
	fr: {
		flanders: 'Ardennes flamandes',
		'west-flanders': 'Flandre-Occidentale',
		hageland: 'Brabant et Hageland',
		haspengouw: 'Hesbaye',
		limburg: 'Limbourg',
		nijmegen: 'Nimègue',
		utrecht: 'Collines d’Utrecht',
		'north-limburg': 'Limbourg du Nord',
		holland: 'Hollande',
		'black-forest': 'Forêt-Noire',
		pyrenees: 'Pyrénées',
		basque: 'Pays basque',
		asturias: 'Asturies et Cantabrie',
		galicia: 'Galice',
		catalonia: 'Catalogne',
		mallorca: 'Majorque',
		canaries: 'Îles Canaries',
		andalusia: 'Andalousie',
		valencia: 'Valence',
		'central-spain': 'Centre de l’Espagne',
		corsica: 'Corse',
		sardinia: 'Sardaigne',
		sicily: 'Sicile',
		'french-alps': 'Alpes françaises',
		piedmont: 'Piémont et Aoste',
		friuli: 'Frioul',
		lombardy: 'Lombardie et Trentin',
		apennines: 'Apennins',
		'southern-italy': 'Italie du Sud',
		sudetes: 'Sudètes',
		carpathians: 'Carpates'
	},
	nl: {
		flanders: 'Vlaamse Ardennen',
		'west-flanders': 'West-Vlaanderen',
		hageland: 'Brabant en Hageland',
		ardennes: 'Ardennen',
		utrecht: 'Utrechtse Heuvelrug',
		'north-limburg': 'Noord-Limburg',
		vosges: 'Vogezen',
		'black-forest': 'Zwarte Woud',
		pyrenees: 'Pyreneeën',
		basque: 'Baskenland',
		asturias: 'Asturië en Cantabrië',
		galicia: 'Galicië',
		catalonia: 'Catalonië',
		canaries: 'Canarische Eilanden',
		andalusia: 'Andalusië',
		'central-spain': 'Midden-Spanje',
		sardinia: 'Sardinië',
		sicily: 'Sicilië',
		'massif-central': 'Centraal Massief',
		'french-alps': 'Franse Alpen',
		piedmont: 'Piëmont en Aosta',
		dolomites: 'Dolomieten',
		lombardy: 'Lombardije en Trentino',
		apennines: 'Apennijnen',
		'southern-italy': 'Zuid-Italië',
		sudetes: 'Sudeten',
		carpathians: 'Karpaten'
	}
};

/** The area a climb is in, by its top, by its English name; null outside every area. */
export function areaOf(top: LatLng): Area | null {
	const found = AREAS.find(({ boxes }) =>
		boxes.some(
			([south, west, north, east]) =>
				top.lat >= south && top.lat < north && top.lng >= west && top.lng < east
		)
	);
	return found ? { id: found.id, name: found.name } : null;
}

/**
 * An area's name in the active language. Climbs are prepared in a worker, which does not know the
 * language, so the page asks for the name afterwards.
 */
export const areaName = ({ id, name }: Area): string => NAMES[getLocale()]?.[id] ?? name;
