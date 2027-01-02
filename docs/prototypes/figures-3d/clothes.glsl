// SPDX-License-Identifier: Apache-2.0
// Clothes that more than one figure wears, and their colors.
/** The helmet around its own middle. */
float helmetIn(vec3 q) {
	float d = ell(q, vec3(9.3, 8.6, 12.0));
	d = smax(d, -(q.y + 2.6 + 0.16 * q.z), 1.2);
	// Long vents from the front to the back.
	vec3 m = vec3(abs(q.x), q.yz);
	float vent = 1e3;
	for (int i = 0; i < 3; i++) {
		float x = float(i) * 3.5;
		vec3 a = vec3(x * 1.02, 8.9 - 0.11 * x * x, -2.0), b = vec3(x * 0.72, 3.0 - 0.06 * x * x, -11.4);
		vent = min(vent, cap(m, a, b, 1.05, 0.75));
		vent = min(vent, cap(m, vec3(x, 6.6 - 0.1 * x * x, 6.6), vec3(x * 0.95, 1.5, 11.6 - 0.11 * x * x), 0.55, 1.0));
	}
#ifdef SIDE
	vent = min(vent, cap(m, vec3(8.6, 0.7, 6.6), vec3(9.5, 2.7, -1.0), 0.85, 1.5));
	vent = min(vent, cap(m, vec3(9.4, 2.7, -4.6), vec3(7.6, 2.4, -9.6), 1.5, 0.9));
	vent = min(vent, cap(m, vec3(6.9, 4.5, 7.0), vec3(8.0, 5.6, -0.6), 0.7, 1.15));
	vent = min(vent, cap(m, vec3(7.8, 5.5, -4.0), vec3(6.0, 4.6, -9.4), 1.2, 0.8));
	vent = min(vent, cap(m, vec3(5.0, 6.9, 4.4), vec3(5.4, 7.5, -0.8), 0.5, 0.85));
	vent = min(vent, cap(m, vec3(5.2, 7.3, -3.6), vec3(4.2, 6.6, -8.0), 0.8, 0.5));
#endif
	return smax(d, -vent, 0.5) * 1.0;
}
float helmet(vec3 p) { return helmetIn(inHead(p) - vec3(0, 4.2, -1.2)); }
Tones helmetPaint(vec3 q) {
	if (ell(q, vec3(9.3, 8.6, 12.0)) < -0.35) return coal();
	if (q.y < -1.5 - 0.16 * q.z) return shorts();
	if (abs(abs(q.x) - 1.75) < 0.42) return coral();
#ifdef SIDE
	if (abs(q.y - 3.9 + 0.02 * q.z * q.z) < 0.36) return coral();
#endif
	return white();
}
Tones helmetInk(vec3 p) { return helmetPaint(inHead(p) - vec3(0, 4.2, -1.2)); }
float brimOn(vec3 q) {
	q.y += 0.026 * q.x * q.x + 0.05 * (q.z - 9.0);
	return max(ell(q - vec3(0, 3.0, 9.5), vec3(7.4, 0.9, 9.0)), 6.4 - q.z);
}
float capOn(vec3 q) {
	float d = ell(q - vec3(0, 2.8, -0.8), vec3(8.5, 9.4, 10.1));
	d = smax(d, -(q.y - 1.6 + 0.1 * q.z), 0.5);
	// The half-round opening at the back, above the strap.
	d = smax(d, -max(length(vec2(q.x, q.y - 3.0)) - 2.7, q.z + 6.0), 0.4);
	return min(d, brimOn(q)) * 0.95;
}
float capOf(vec3 p) { return capOn(inHead(p)); }
Tones capPaint(vec3 q) {
	if (brimOn(q) < 0.1 || (q.y < 3.0 && q.z < 0.0)) return coral();
	if (abs(q.x) < 0.25 || abs(abs(q.x) - 4.6 + 0.02 * q.z * q.z) < 0.2) return Tones(vec3(0.5, 0.58, 0.65), vec3(0.66, 0.73, 0.79), vec3(0.8, 0.85, 0.89), vec3(0.86, 0.9, 0.93));
	return white();
}
Tones capInk(vec3 p) { return capPaint(inHead(p)); }
// The loose leg of the shorts: a cone that the thigh pushes along.
float leg0(vec3 p, int i, float two) {
	float s = along(p, hp[i], kn[i]);
	vec3 a = hp[i] + vec3(0, 3, 0), b = mix(hp[i], kn[i], 0.5) + vec3(i == 0 ? 0.7 : -0.7, -0.6, -0.6);
	float d = cap(p, a, b, 10.2 * mix(1.0, 0.97, her), 11.0 * mix(1.0, 0.95, her));
	d += 0.25 * sin(atan(p.x - b.x, p.z - b.z) * 5.0) * smoothstep(0.1, 0.5, s);
	d = min(d, two - 0.9);
	d = smax(d, (s - mix(0.5, 0.4, her)) * 44.0, 0.5);
	return d;
}
// Where a sleeveless shirt is open: at the arms and at the neck. `c` is a place in the chest.
#ifdef SIDE
// From the side hers is small and high, so that the shirt covers all of the chest.
float armHole(vec3 c) { return length((vec2(abs(c.x), c.y) - vec2(19.6 * mix(1.0, WIDTH, her), mix(-8.5, -4.2, her))) / vec2(1.0, 1.55)) - mix(8.2, 5.2, her) + her * 9.0 * smoothstep(2.0, 6.0, c.z); }
#else
float armHole(vec3 c) { return length((vec2(abs(c.x), c.y) - vec2(19.6 * mix(1.0, WIDTH, her), -8.5)) / vec2(1.0, 1.55)) - 8.2; }
#endif
float neckHole(vec3 c, float r) { return length((vec2(abs(c.x), c.y) - vec2(0, 4.5)) / vec2(1.0, 0.95)) - r; }
int footOf(vec3 p) { return length(p - an[0]) < length(p - an[1]) ? 0 : 1; }
/** A running shoe (11) and its white foam with rubber under it (12). */
Tones trainerInk(vec3 p, float id) {
	vec3 q = inFoot(p, footOf(p));
	if (id == 12.0) {
		if (q.y > -8.55 + 1.6 * smoothstep(13.0, 21.0, q.z)) return white();
		if (fract(q.z * 0.23) < 0.24 || (abs(q.x) < 0.8 && q.z < 12.0)) return white();
		return gold();
	}
	if (q.z < -3.4 && abs(q.x) < 1.3 && q.y > -3.5) return gold();
	if (abs(q.z - 3.0 + 0.5 * q.y) < 0.8 && abs(q.x) > 2.0) return white();
	if (q.y > 1.3) return coal();
	return coral();
}
