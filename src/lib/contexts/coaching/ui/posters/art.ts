// SPDX-License-Identifier: Apache-2.0
/**
 * @file The drawings on the posters, one for each goal. The letters and numbers are lines and curves in
 * the form that browsers draw.
 */

import {
	bar,
	circle,
	ellipse,
	path,
	pine,
	poplar,
	rect,
	row,
	type Shape
} from '$lib/ui/poster/shapes';
import type { PosterId } from './poster';

/** Every poster is drawn in this box and cropped to its button. */
export const POSTER_BOX = { width: 390, height: 620 } as const;

/** The portrait posters: one flat landscape per goal. */
export const POSTER_ART: Readonly<Record<PosterId, readonly Shape[]>> = {
	'gpx-route': [
		path('M0 372 74 300 128 340 196 262 262 330 318 292 390 352V620H0z', 'route-far'),
		path('M0 436C70 392 120 430 190 388S318 400 390 362V620H0z', 'route-ground-1'),
		path('M0 506C90 462 180 508 262 470S350 462 390 470V620H0z', 'route-ground-2'),
		path('M0 566C90 532 200 556 390 526V620H0z', 'route-ground-3'),
		{
			d: 'M60 620C150 588 306 582 270 540S128 512 176 470 268 440 236 396',
			stroke: 'route-road',
			width: 9
		},
		rect(233, 336, 5, 62, 'route-ground-3'),
		path('M238 336h40l-10 13 10 13h-40z', 'route-flag')
	],
	'gran-fondo': [
		circle(282, 262, 62, 'fondo-sun'),
		path('M0 350C60 300 110 330 170 296S300 250 390 318V620H0z', 'fondo-hill-1'),
		path('M0 404C80 350 150 402 220 362S340 330 390 372V620H0z', 'fondo-ground-1'),
		path('M0 470C70 420 160 462 240 430S350 420 390 440V620H0z', 'fondo-ground-2'),
		path('M0 540C90 490 190 520 270 498S360 500 390 506V620H0z', 'fondo-ground-3'),
		path(
			'M236 431C210 446 262 456 250 470S170 486 186 504 300 528 262 560 150 590 140 620H214C226 596 330 570 330 534S214 502 218 490 288 478 284 460 240 446 246 430z',
			'fondo-road'
		)
	],
	century: [
		circle(86, 250, 30, 'century-sun'),
		path('M210 268h70a18 18 0 0 0 0-36 26 26 0 0 0-50-6 22 22 0 0 0-20 42z', 'century-cloud'),
		rect(0, 380, 390, 240, 'century-ground-1'),
		rect(0, 380, 390, 20, 'century-field-2'),
		path('M195 392 0 470V620H60zM195 392 390 470V620H330z', 'century-ground-2'),
		path('M195 392 0 420V446zM195 392 390 420V446z', 'century-field-1'),
		path('M190 392h10L300 620H90z', 'century-road'),
		...row(5, (i) =>
			path(
				`M${194 - i} ${408 + i * i * 11}h${2 + i * 2}l${1 + i} ${8 + i * 7}h${-(4 + i * 4)}z`,
				'paper'
			)
		),
		...row(7, (i) => poplar(18 + i * 22, 394 + (6 - i) * 2, 96 - i * 11, 'century-ground-3')),
		...row(5, (i) => poplar(372 - i * 24, 396 + (4 - i) * 2, 78 - i * 11, 'century-ground-3'))
	],
	'holiday-rides': [
		circle(195, 330, 70, 'holiday-sun'),
		path('M0 350l40-26 34 14 30-10 26 22z', 'holiday-island'),
		rect(0, 350, 390, 140, 'holiday-sea'),
		...row(6, (i) => bar(133 + i * 7, 362 + i * 18, 124 - i * 14, 6, 'holiday-sun')),
		path('M0 450C90 430 150 486 250 474S360 440 390 452V620H0z', 'holiday-ground-1'),
		path('M0 520C100 494 210 540 390 512V620H0z', 'holiday-ground-3'),
		...[
			rect(290, 402, 5, 110, 'holiday-ground-3'),
			path('M232 408a60 50 0 0 1 120 0z', 'holiday-parasol'),
			path('M272 408a20 50 0 0 1 40 0z', 'paper')
		].map((shape) => ({ ...shape, transform: 'rotate(-12 292 440)' }))
	],
	'mountain-stage-5': [
		path('M0 420 70 320 120 368 214 214 300 340 340 300 390 366V620H0z', 'mountain-far-2'),
		path(
			'M214 214 178 273 200 266 214 284 232 262 258 278zM70 320 50 349 68 344 82 354 88 337zM340 300l-20 20 18-3 14 8 2-9z',
			'paper'
		),
		path('M0 480 96 372 176 452 268 350 390 470V620H0z', 'mountain-ground-1'),
		path('M0 560 130 456 250 540 330 490 390 530V620H0z', 'mountain-ground-3'),
		{
			d: 'M40 620 250 584 96 552 214 524 120 500 176 480 134 462',
			stroke: 'mountain-road',
			width: 7
		}
	],
	'half-marathon': [
		circle(300, 256, 36, 'paper'),
		...row(9, (i) =>
			rect(i * 46 - 8, 300 + ((i * 53) % 78), 40, 200, i % 2 ? 'half-city-1' : 'half-city-2')
		),
		rect(0, 440, 390, 180, 'half-ground-2'),
		rect(0, 420, 390, 20, 'half-stone'),
		...row(4, (i) =>
			path(
				`M${i * 104 - 10} 440a52 60 0 0 1 104 0v52h-12v-50a40 46 0 0 0-80 0v50h-12z`,
				'half-stone'
			)
		),
		...row(8, (i) => bar(20 + ((i * 97) % 330), 512 + i * 12, 46, 4, 'half-glint'))
	],
	marathon: [
		circle(92, 262, 34, 'marathon-sun'),
		...row(8, (i) =>
			rect(
				i * 52 - 10,
				250 + ((i * 71) % 110),
				46,
				300,
				i % 2 ? 'marathon-city-1' : 'marathon-city-2'
			)
		),
		...row(6, (i) => rect(i * 70 - 14, 360 + ((i * 47) % 60), 60, 200, 'marathon-city-3')),
		...row(24, (i) =>
			rect(4 + (i % 6) * 70 + (i % 3) * 9, 432 + Math.floor(i / 6) * 22, 8, 11, 'marathon-window')
		),
		path('M150 500h90L390 620H0z', 'marathon-ground-2'),
		rect(0, 520, 390, 100, 'marathon-ground-2'),
		path('M188 506h14l60 114H128z', 'marathon-road'),
		rect(96, 424, 12, 116, 'marathon-flag'),
		rect(282, 424, 12, 116, 'marathon-flag'),
		rect(96, 416, 198, 36, 'marathon-flag'),
		...row(12, (i) => rect(108 + i * 14.5, i % 2 ? 434 : 424, 14.5, 10, 'paper'))
	],
	'trail-stage-5': [
		path('M0 360 90 270 150 320 240 236 330 316 390 280V620H0z', 'trail-far-2'),
		...row(9, (i) => pine(16 + i * 46, 424 + ((i * 31) % 26), 90, 'trail-wood-2')),
		rect(0, 420, 390, 200, 'trail-wood-2'),
		...row(7, (i) => pine(-4 + i * 66, 498 + ((i * 29) % 22), 130, 'trail-ground-1')),
		rect(0, 496, 390, 130, 'trail-ground-1'),
		path('M0 552C100 520 220 560 390 530V620H0z', 'trail-ground-3'),
		pine(34, 588, 190, 'trail-ground-3'),
		pine(362, 582, 210, 'trail-ground-3'),
		{
			d: 'M176 620C240 596 150 574 206 548S196 508 226 494',
			stroke: 'trail-road',
			width: 9,
			dash: '1 17'
		}
	],
	fitness: [
		...(
			[
				[330, 232, 'fitness-track-2'],
				[282, 192, 'paper'],
				[278, 188, 'fitness-track-2'],
				[234, 152, 'fitness-ground-1'],
				[186, 112, 'paper'],
				[182, 108, 'fitness-ground-1'],
				[138, 72, 'fitness-ground-2']
			] as const
		).map(([rx, ry, fill]) => ellipse(195, 520, rx, ry, fill)),
		rect(0, 540, 390, 80, 'fitness-ground-3'),
		circle(94, 344, 12, 'fitness-sun')
	]
};
