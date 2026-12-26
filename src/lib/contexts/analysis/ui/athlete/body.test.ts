// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { arm, body, head, leg, SHAPES, tail, torso, type Part, type Role } from './body';

const ROLES: readonly Role[] = [
	'skin',
	'skinShade',
	'skinLine',
	'kit',
	'kitDark',
	'hair',
	'accent',
	'heart',
	'white',
	'ink',
	'floor'
];

/** Every part carries its tag's geometry and a known role. */
function check(parts: readonly Part[]) {
	for (const part of parts) {
		expect(ROLES).toContain(part.role);
		if (part.tag === 'path') expect(part.d).toBeTruthy();
		if (part.tag === 'circle') {
			expect(part.cx).toBeTypeOf('number');
			expect(part.cy).toBeTypeOf('number');
			expect(part.r).toBeTypeOf('number');
		}
		if (part.tag === 'ellipse') {
			expect(part.rx).toBeTypeOf('number');
			expect(part.ry).toBeTypeOf('number');
		}
		if (part.tag === 'rect') {
			expect(part.width).toBeTypeOf('number');
			expect(part.height).toBeTypeOf('number');
		}
		if (part.stroke !== undefined) expect(part.stroke).toBeGreaterThan(0);
	}
}

it('both figures, dressed for both sports, use only known roles and complete geometry', () => {
	for (const who of ['man', 'woman'] as const) {
		for (const ride of [true, false]) {
			check(leg(who, ride));
			check(arm(who, ride));
			check(head(who, ride));
			check(tail(who));
			check(torso(who, ride));
			check(body(who, ride, 72.6));
			check(body(who, ride, null));
		}
	}
});

it('the woman has a ponytail and the man does not', () => {
	expect(tail('woman').length).toBeGreaterThan(0);
	expect(tail('man')).toHaveLength(0);
});

it('the scales needle turns with the weight and rests at zero without one', () => {
	const needle = (kg: number | null) =>
		body('man', true, kg).find((part) => part.d === 'M100 425V410')!;
	expect(needle(70).transform).toBe('rotate(0 100 425)');
	expect(needle(120).transform).toBe('rotate(90 100 425)');
	expect(needle(null).transform).toBe('rotate(0 100 425)');
});

it('mirrors a limb to both sides of the drawing', () => {
	const parts = body('man', true, 72.6);
	const mirrored = parts.filter((part) => part.transform?.includes('scale(-1 1)'));
	expect(mirrored.length).toBeGreaterThan(0);
	for (const part of mirrored) expect(part.transform).toContain('translate(200 0)');
});

it('the head is neutral: no eyes, brows, nose or mouth on either figure', () => {
	for (const who of ['man', 'woman'] as const) {
		for (const ride of [true, false]) {
			const parts = head(who, ride);
			// The mouth was heart-colored; the eyes were ink circles.
			expect(parts.some((part) => part.role === 'heart')).toBe(false);
			expect(parts.some((part) => part.tag === 'circle' && part.role === 'ink')).toBe(false);
		}
	}
});

it('keeps both SHAPES complete', () => {
	for (const who of ['man', 'woman'] as const) {
		const shape = SHAPES[who];
		for (const key of ['leg', 'arm', 'torso', 'chest', 'face', 'faceShade'] as const)
			expect(shape[key]).toBeTruthy();
		expect(shape.hip).toBeTypeOf('number');
		expect(shape.hand).toBeTypeOf('number');
	}
});
