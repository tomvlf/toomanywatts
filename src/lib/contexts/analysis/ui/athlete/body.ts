// SPDX-License-Identifier: Apache-2.0
// The figure of the Athlete page "Your body" as pure parts: a tag, its geometry and a role whose
// color the component takes from a token. Ported from
// docs/prototypes/time-machine/a1-your-body.html: both SHAPES, both sets of clothes and the
// scales. The head is neutral and faceless — no eyes, brows, nose or mouth — per the owner's
// request; the man/woman shapes, the hair and the clothes stay. No colors here, no markup:
// Body.svelte turns a role into a token.

/** The figure: a woman or a man, each with her or his own background and clothes. */
export type Body = 'woman' | 'man';

/** Half a body, the viewer's left, in a drawing 200 wide and 440 high. */
export const SHAPES = {
	man: {
		leg: 'M64 200C55 226 57 262 67 298C69 306 67 312 66 320C60 342 67 366 75 392H88C90 370 98 346 92 322C90 314 91 306 92 299C97 275 100 245 99.5 212z',
		arm: 'M66 84C52 84 46 95 45 110C44 124 40 136 39 150C35 163 34 178 36 196H45C49 181 54 168 54 153C58 141 62 130 66 118z',
		torso:
			'M88 72C80 78 70 81 62 85L61 118C62 138 69 152 68.5 170C68 184 63 192 62 206H138C137 192 132 184 131.5 170C131 152 138 138 139 118L138 85C130 81 120 78 112 72Q100 82 88 72z',
		chest: 'M69 123C76 132 91 131 97 124M131 123C124 132 109 131 103 124',
		face: 'M81 26C80 44 82 52 89 59Q100 68 111 59C118 52 120 44 119 26z',
		faceShade: 'M81 26C80 44 82 52 89 59C86 50 85 38 86 26z',
		hip: 62.5,
		hand: 0
	},
	woman: {
		leg: 'M61 200C51 226 57 264 69 298C71 306 69 312 68 320C63 342 70 366 77 392H88C90 370 97 346 92 322C90 314 91 306 92 299C97 275 100 245 99.5 212z',
		arm: 'M72 86C58 85 52 95 51 110C50 124 46 136 45 150C42 163 40 178 41 196H49C52 181 56 168 57 153C60 141 65 130 70 118z',
		torso:
			'M89 72C82 78 74 82 67 86L66 116C67 138 75 150 74 166C72 182 62 192 60 206H140C138 192 128 182 126 166C125 150 133 138 134 116L133 86C126 82 118 78 111 72Q100 82 89 72z',
		chest: 'M69 118C70 134 92 136 98 122M131 118C130 134 108 136 102 122',
		face: 'M82 26C81 43 84 52 91 60Q100 67.5 109 60C116 52 119 43 118 26z',
		faceShade: 'M82 26C81 43 84 52 91 60C87 51 86 38 87 26z',
		hip: 59,
		hand: 4.5
	}
} as const;

/** The roles a part can have; Body.svelte maps each to one token. */
export type Role =
	| 'skin'
	| 'skinShade'
	| 'skinLine'
	| 'kit'
	| 'kitDark'
	| 'hair'
	| 'accent'
	| 'heart'
	| 'white'
	| 'ink'
	| 'floor';

/** One painted part of the figure, in paint order. */
export type Part = Readonly<{
	/** The kind of shape. */
	tag: 'path' | 'circle' | 'ellipse' | 'rect';
	/** What it is; this decides its color. */
	role: Role;
	/** Path data of a `path`. */
	d?: string;
	/** Geometry of a `circle`, `ellipse` or `rect`. */
	cx?: number;
	/** The middle, from the top. */
	cy?: number;
	/** The radius of a circle. */
	r?: number;
	/** Half the width of an oval, or how round a corner is. */
	rx?: number;
	/** Half the height of an oval. */
	ry?: number;
	/** The left edge. */
	x?: number;
	/** The top edge. */
	y?: number;
	/** The width. */
	width?: number;
	/** The height. */
	height?: number;
	/** A stroked part: the stroke width, and no fill. */
	stroke?: number;
	/** How solid the color is: 1 is solid, 0 is invisible. */
	opacity?: number;
	/** The clip path the part is painted inside of. */
	clip?: 'leg' | 'arm' | 'torso';
	/** A transform, composed outside any mirroring. */
	transform?: string;
}>;

/** Turns a part around to the other side of the body. */
const MIRROR = 'translate(200 0) scale(-1 1)';

/** A stroked line, round ends and joins. */
const line = (
	d: string,
	role: Role,
	stroke: number,
	opacity = 1,
	extra: Partial<Part> = {}
): Part => ({ tag: 'path', d, role, stroke, opacity, ...extra });

/** A filled path. */
const fill = (d: string, role: Role, extra: Partial<Part> = {}): Part => ({
	tag: 'path',
	d,
	role,
	...extra
});

/** The part and its mirror on the other side of the drawing. */
const mirror = (parts: readonly Part[]): Part[] =>
	parts.flatMap((part) => [
		part,
		{ ...part, transform: part.transform ? `${MIRROR} ${part.transform}` : MIRROR }
	]);

/** One leg, with its sock, short and shoe, dressed for the sport. */
export function leg(who: Body, ride: boolean): Part[] {
	const { leg: LEG, hip } = SHAPES[who];
	const hem = ride ? 250 : 236;
	const sock = ride ? 358 : 374;
	const shoe: Part[] = ride
		? [
				fill('M72 386H91C95 392 96 398 96 405H60C58 397 64 392 72 386z', 'heart'),
				fill('M60 401H95V405H60z', 'white'),
				line('M69 393L92 391M65 399L94 397', 'white', 2.5),
				{ tag: 'circle', cx: 80, cy: 392, r: 3.5, role: 'ink' }
			]
		: [
				fill('M72 384H91C95 390 96 396 96 402H59C58 395 64 390 72 384z', 'heart'),
				fill('M58 400H96V405H60Q58 404 58 400z', 'white'),
				line('M75 388L87 391M87 388L74 392M72 395L88 396M89 392L70 397', 'white', 1.5),
				line('M87 387Q92 392 93 397', 'white', 1.5, 0.7)
			];
	return [
		fill(LEG, 'skin'),
		line(
			'M99 206C99 250 95 280 92 299C90 312 92 318 93 324C97 346 90 372 88 392',
			'skinShade',
			9,
			1,
			{
				clip: 'leg'
			}
		),
		{
			tag: 'ellipse',
			cx: 79,
			cy: 312,
			rx: 5.5,
			ry: 7,
			role: 'skinShade',
			opacity: 0.3,
			clip: 'leg'
		},
		line('M73 309Q79 315 86 309', 'skinLine', 1.6, 1, { clip: 'leg' }),
		{ tag: 'path', d: `M50 ${sock}H110V400H50z`, role: 'white', clip: 'leg' },
		{ tag: 'path', d: `M50 ${sock}H110V${sock + 5}H50z`, role: 'kit', clip: 'leg' },
		{ tag: 'path', d: `M50 ${sock + 9}H110V${sock + 11}H50z`, role: 'kit', clip: 'leg' },
		line(`M92 ${sock + 8}C91 380 89 386 88 392`, 'floor', 5, 0.6, { clip: 'leg' }),
		...(ride
			? [
					{
						tag: 'path' as const,
						d: `M50 190H110V${hem}H50z`,
						role: 'kitDark' as const,
						clip: 'leg' as const
					},
					{
						tag: 'path' as const,
						d: `M50 ${hem - 9}H110V${hem}H50z`,
						role: 'kit' as const,
						clip: 'leg' as const
					}
				]
			: [
					fill(`M${hip} 204H100V222L98 ${hem}Q76 ${hem + 5} ${hip - 8.5} ${hem - 2}z`, 'kitDark'),
					line(`M${hip + 0.5} 210L${hip - 5.5} ${hem - 3}`, 'white', 3, 0.9)
				]),
		...shoe
	];
}

/** One arm, with its hand and, for a ride, its sleeve. */
export function arm(who: Body, ride: boolean): Part[] {
	const { arm: ARM, hand: dx } = SHAPES[who];
	const cuff = 138;
	const fingers = 'M36.5 206L35 218M39.5 208L38.5 222M42.5 208L42 221M45.5 206L45.5 217';
	const hand: Part[] = [
		line(fingers, 'skin', 3.6),
		line('M45 199L50 209', 'skin', 4),
		fill('M36 192H45C48 198 48 204 47 209H35C33 204 34 198 36 192z', ride ? 'kitDark' : 'skin')
	].map((part) => ({ ...part, transform: `translate(${dx} 0)` }));
	return [
		...hand,
		fill(ARM, 'skin'),
		line('M66 112C60 132 55 146 54 156C53 170 48 184 45 198', 'skinShade', 7 + dx / 2, 1, {
			clip: 'arm'
		}),
		line('M64 90Q58 98 56 108', 'skinShade', 5, 0.35, { clip: 'arm' }),
		line('M43 152Q47 155 51 152', 'skinLine', 1.6, 1, { clip: 'arm' }),
		...(ride
			? [
					{
						tag: 'path' as const,
						d: `M30 80H70V${cuff}H30z`,
						role: 'kit' as const,
						clip: 'arm' as const
					},
					line('M66 92C59 104 59 116 59 128', 'kitDark', 6, 0.4, { clip: 'arm' }),
					{
						tag: 'path' as const,
						d: `M30 ${cuff - 8}H70V${cuff}H30z`,
						role: 'white' as const,
						clip: 'arm' as const
					}
				]
			: [])
	];
}

/** The head: a neutral face without features, with ears, a helmet for a ride or hair for a run. */
export function head(who: Body, ride: boolean): Part[] {
	const parts: Part[] = [
		fill('M89 50H111V70C112 75 116 78 120 82H80C84 78 88 75 89 70z', 'skin'),
		fill('M89 56C94 66 106 66 111 56V66C106 72 94 72 89 66z', 'skinShade'),
		...mirror([
			{ tag: 'ellipse', cx: 80, cy: 41, rx: 4, ry: 6.5, role: 'skin' },
			line('M79 38Q82 41 80 45', 'skinLine', 1.5)
		]),
		fill(SHAPES[who].face, 'skin'),
		// Volume without a face: a soft shade along both temples, inside the head's outline.
		...mirror([fill(SHAPES[who].faceShade, 'skinShade', { opacity: 0.5 })])
	];
	if (ride)
		parts.push(
			line('M82 32C82 46 88 56 96 64M118 32C118 46 112 56 104 64', 'ink', 1.3),
			fill('M80 27H85L82 40H80zM120 27H115L118 40H120z', 'hair'),
			fill('M75 32C73 2 127 2 125 32Q100 22 75 32z', 'kitDark'),
			line('M77 29Q100 19 123 29', 'kit', 3),
			line('M88 11L85 20M100 8V18M112 11L115 20M80 20L79 24M120 20L121 24', 'floor', 4),
			line('M84 14L82 22M116 14L118 22', 'floor', 2.5, 0.6)
		);
	else
		parts.push(
			fill('M79 38C74 4 126 4 121 38C119 32 118 28 115 25Q100 30 85 25C82 28 81 32 79 38z', 'hair'),
			line('M80 28Q100 19 120 28', 'accent', 5),
			line('M88 12Q86 18 86 22M100 9V20M112 12Q114 18 114 22', 'floor', 1.6, 0.35)
		);
	return parts;
}

/** Her ponytail, over the shoulder; nothing for the man. */
export function tail(who: Body): Part[] {
	return who === 'woman'
		? [
				fill('M85 56C73 64 69 84 74 110C84 102 90 84 91 67z', 'hair'),
				line('M84.5 63L91 67', 'accent', 3.5)
			]
		: [];
}

/** The torso in its kit, with the belt, and the collar of the sport. */
export function torso(who: Body, ride: boolean): Part[] {
	const parts: Part[] = [
		fill(SHAPES[who].torso, 'kit', { clip: 'torso' }),
		line('M139 112C138 138 130 152 131 170C131 184 137 192 138 206', 'kitDark', 12, 0.45, {
			clip: 'torso'
		}),
		line(SHAPES[who].chest, 'kitDark', 2, 0.45, { clip: 'torso' }),
		...mirror([line('M70 90Q66 102 67 116', 'kitDark', 1.5, 0.5, { clip: 'torso' })]),
		{
			tag: 'path',
			d: 'M50 172Q100 180 150 172V186Q100 194 50 186z',
			role: 'white',
			opacity: 0.92,
			clip: 'torso'
		}
	];
	if (ride) {
		parts.push(
			{ tag: 'path', d: 'M50 200Q100 208 150 200V210H50z', role: 'kitDark', clip: 'torso' },
			line('M100 78V202', 'kitDark', 2, 1, { clip: 'torso' }),
			fill('M87 70Q100 82 113 70L115 77Q100 91 85 77z', 'kitDark'),
			{ tag: 'rect', x: 98.5, y: 86, width: 3, height: 6, role: 'white' }
		);
	} else
		parts.push(
			line('M87 73Q100 94 113 73', 'white', 3),
			line('M64 198Q100 204 136 198', 'kitDark', 2, 0.35, { clip: 'torso' })
		);
	return parts;
}

/**
 * You, standing on the scales, dressed for the sport: the scales first, then both legs, the
 * shorts of a ride, the head, the arms and torso in their paint order, the ponytail, the watch
 * and the heart. `kg` turns the scales' needle; null leaves it at zero.
 */
export function body(who: Body, ride: boolean, kg: number | null): Part[] {
	const { hip, hand } = SHAPES[who];
	const turn = kg === null ? 0 : ((kg - 70) / 50) * 90;
	const ticks: Part[] = [-60, -30, 0, 30, 60].map((angle) => ({
		tag: 'path',
		d: 'M100 397V400',
		role: 'ink',
		stroke: 1.5,
		transform: `translate(0 9) rotate(${angle} 100 417)`
	}));
	return [
		{ tag: 'ellipse', cx: 100, cy: 430, rx: 92, ry: 8, role: 'ink', opacity: 0.18 },
		fill(
			'M42 404H158Q170 404 170 414V422Q170 430 160 430H40Q30 430 30 422V414Q30 404 42 404z',
			'ink'
		),
		fill('M42 404H158Q166 404 169 410H31Q34 404 42 404z', 'kitDark'),
		fill('M79 426a21 21 0 0 1 42 0z', 'white'),
		line('M79 426A21 21 0 0 1 121 426', 'ink', 1, 0.45),
		...ticks,
		line('M100 425V410', 'heart', 2.5, 1, {
			transform: `rotate(${Math.round(turn * 10) / 10} 100 425)`
		}),
		{ tag: 'circle', cx: 100, cy: 425, r: 2.2, role: 'ink' },
		...mirror(leg(who, ride)),
		...(ride
			? [fill(`M${hip + 1} 202H${199 - hip}V214Q116 214 100 226Q84 214 ${hip + 1} 214z`, 'kitDark')]
			: []),
		...head(who, ride),
		...(ride
			? [...mirror(arm(who, ride)), ...torso(who, ride)]
			: [...torso(who, ride), ...mirror(arm(who, ride))]),
		...tail(who),
		{ tag: 'path', d: 'M153 186H166V193H153z', role: 'ink', transform: `translate(${-hand} 0)` },
		{
			tag: 'rect',
			x: 154,
			y: 184,
			width: 10,
			height: 11,
			rx: 3,
			role: 'ink',
			transform: `translate(${-hand} 0)`
		},
		{
			tag: 'rect',
			x: 156,
			y: 186.5,
			width: 6,
			height: 6,
			rx: 1.5,
			role: 'accent',
			transform: `translate(${-hand} 0)`
		},
		fill(
			'M118 128C106 120 103 114 103 108A8 8 0 0 1 118 105A8 8 0 0 1 133 108C133 114 130 120 118 128z',
			'heart'
		),
		line('M108 108Q108 104 112 103.5', 'white', 2, 0.8)
	];
}
