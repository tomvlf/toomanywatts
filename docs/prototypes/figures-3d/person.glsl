// SPDX-License-Identifier: Apache-2.0
// One person for every sport on land: the bones come from the page, the muscles, the clothes and the
// light are here. Cm; x to the right, y up, z ahead. Side 0 is the right of the picture.
uniform vec3 hips, top, headAt;                       // the pelvis, the base of the neck, the head
uniform vec3 pelvisAxes[3], chestAxes[3], headAxes[3]; // right, up and front of each
uniform vec3 sh[2], el[2], wr[2], hand[2];            // shoulder, elbow, wrist; the way the hand points
uniform vec3 hp[2], kn[2], an[2], toe[2], sole[2];    // hip, knee, ankle; where the foot points, its up
uniform float outfit;                                 // 0 ride, 1 run, 2 swim, 3 row

vec3 into(vec3 p, vec3 c, vec3 ax[3]) { p -= c; return vec3(dot(p, ax[0]), dot(p, ax[1]), dot(p, ax[2])); }
/** A box with round edges. */
float box3(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
/** How far along a bone a place is: 0 at its start, 1 at its end. */
float along(vec3 p, vec3 a, vec3 b) { return dot(p - a, b - a) / dot(b - a, b - a); }
// How wide a woman's chest is next to a man's.
#define WIDTH 0.84
float torso(vec3 p) {
	vec3 c = into(p, top, chestAxes), b = into(p, hips, pelvisAxes);
	// The two halves meet softly in the middle.
	vec3 m = vec3(sqrt(c.x * c.x + 2.5), c.yz), h = vec3(abs(b.x), b.yz);
	float w = mix(1.0, WIDTH, her);
	// The ribs, the chest, the wings of the back and the line from the neck to the shoulders.
	float d = ell(c - vec3(0, -19, 0.2), vec3(15.2 * w, 19.0, 10.6));
	d = smin(d, ell(m - vec3(7.2, mix(-13.0, -15.5, her), mix(6.9, 7.6, her)), mix(vec3(7.8, 6.2, 3.9), vec3(5.9, 5.9, 5.7), her)), mix(3.5, 2.0, her));
	d = smin(d, cap(m, vec3(11.8 * w, -11, -3.5), vec3(8.4 * w, -34, -2.0), 4.6 * w, 3.8), 6.0);
	d = smin(d, cap(m, vec3(2.0, 3.0, -2.2), vec3(15.5 * w, -4.0, -1.2), 4.0, 4.5), 5.0);
	// The shoulder blades with the line of the spine between them.
	d = smin(d, ell(m - vec3(7.6 * w, -14, -8.0), vec3(5.0, 8.0, 3.0)), 3.5);
	// The belly between the ribs and the pelvis.
	vec3 mid = mix(hips, top, 0.38);
	vec3 ax[3]; for (int i = 0; i < 3; i++) ax[i] = normalize(pelvisAxes[i] + chestAxes[i]);
	d = smin(d, ell(into(p, mid, ax), vec3(mix(13.9, 10.3, her), 18.0, mix(9.6, 8.4, her))), 7.0);
	// The pelvis and the seat.
#ifdef SIDE
	// From the side the seat is flat, so the line of the back runs on into the leg.
	d = smin(d, ell(b - vec3(0, 2.0, 1.2), vec3(mix(14.6, 15.7, her), 11.0, mix(9.0, 8.8, her))), 7.0);
	d = smin(d, ell(h - vec3(6.8, -4.2, -2.6), vec3(7.4, 8.0, 6.2)), 4.5);
#else
	d = smin(d, ell(b - vec3(0, 1.5, 0), vec3(mix(14.6, 15.7, her), 10.5, mix(10.2, 9.8, her))), 6.0);
	d = smin(d, ell(h - vec3(7.0, -5.0, -5.6), vec3(7.8, 8.4, 7.0)), 3.5);
#endif
	return smax(d, -cap(c, vec3(0, -4, -13.4), vec3(0, -34, -11.9), 1.6, 1.6), 3.0);
}
float neck(vec3 p) { return cap(p, top + chestAxes[1] * 0.5 - chestAxes[2] * 1.0, headAt - headAxes[1] * 7.0 - headAxes[2] * 1.5, mix(5.8, 4.8, her), mix(5.5, 4.5, her)); }
float arm(vec3 p, int i) {
	float k = mix(1.0, 0.77, her);
	float d = length(p - mix(sh[i], el[i], 0.1)) - 6.4 * k;
	d = smin(d, limb(p, sh[i], el[i], 5.3 * k, 5.1 * k, 3.7 * k, 0.45), 3.0);
	d = smin(d, limb(p, el[i], wr[i], 3.7 * k, 4.3 * k, 2.7 * k, 0.25), 2.2);
	return d;
}
/** The side of a knee that bends out, square to nothing in particular. */
vec3 bendOf(int i) { return normalize(kn[i] - mix(hp[i], an[i], 0.5) + pelvisAxes[2] * 0.01); }
float thigh(vec3 p, int i) {
	float k = mix(1.0, 0.93, her);
	vec3 bend = bendOf(i), out0 = vec3(i == 0 ? 1.0 : -1.0, 0, 0);
	float d = limb(p, hp[i], kn[i], 9.3 * k, 8.8 * k, 5.6 * k, 0.32);
	// The muscle that ends just above the knee, on the inside and on the outside.
	vec3 low = mix(hp[i], kn[i], 0.8);
	d = smin(d, ell(p - low - bend * 2.0 + out0 * 2.6, vec3(3.6, 6.0, 3.8)), 3.0);
	return smin(d, length(p - kn[i] - bend * 0.8) - 5.3 * k, 2.0);
}
float calf(vec3 p, int i) {
	float k = mix(1.0, 0.93, her);
	vec3 bend = bendOf(i), out0 = vec3(i == 0 ? 1.0 : -1.0, 0, 0);
	// Two bellies behind the shin.
	vec3 shin = normalize(an[i] - kn[i]);
	vec3 back = normalize(-bend - shin * dot(-bend, shin));
	vec3 belly = mix(kn[i], an[i], 0.24) + back * 2.1;
	float d = limb(p, kn[i], an[i], 5.5 * k, 5.3 * k, 3.3 * k, 0.28);
	for (int j = 0; j < 2; j++) d = smin(d, cap(p, belly + out0 * (j == 0 ? 1.7 : -1.7), belly + shin * 11.0 + out0 * (j == 0 ? 1.0 : -1.3), 3.8 * k, 2.4 * k), 4.0);
	return d;
}
/** A place in a foot: to the side, up from the ankle, and towards the toes. */
vec3 inFoot(vec3 p, int i) { vec3 q = p - an[i]; return vec3(dot(q, cross(sole[i], toe[i])) * sign(pelvisAxes[2].z), dot(q, sole[i]), dot(q, toe[i])); }
float shoe(vec3 p, int i) {
	vec3 q = inFoot(p, i); q.x *= i == 0 ? 1.0 : -1.0;
	float d = ell(q - vec3(0, -3.0, -1.4), vec3(4.3, 5.4, 5.8));
	d = smin(d, ell(q - vec3(0.3, -5.4, 9.5), vec3(4.9, 4.0, 11.0)), 5.0);
	d = smin(d, cap(q, vec3(0, -1.0, -0.6), vec3(0, 1.6, -0.4), 4.3, 4.2), 2.0);
	return smax(d, -q.y - 7.0, 0.8);
}
float underfoot(vec3 p, int i, float thick) {
	vec3 q = inFoot(p, i); q.x *= i == 0 ? 1.0 : -1.0;
	float h = clamp((q.z + 2.6) / 17.0, 0.0, 1.0);
	float side = length(q.xz - vec2(0.5 * h, -2.6 + 17.0 * h)) - mix(4.4, 4.9, h) + 0.9 * smoothstep(0.2, 0.45, h) * smoothstep(0.75, 0.5, h);
	float bottom = -9.0 + 1.6 * smoothstep(13.0, 21.0, q.z);
	vec2 e = vec2(side, abs(q.y - bottom - thick * 0.5) - thick * 0.5) + 0.5;
	return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.5;
}
// The head: eyes at the height of 0, the face at the front.
vec3 inHead(vec3 p) { return into(p, headAt, headAxes) / mix(1.08, 1.03, her); }
float face(vec3 p) {
	vec3 q = inHead(p), m = vec3(abs(q.x), q.yz);
	float d = ell(q - vec3(0, 2.2, -0.6), vec3(7.5, 9.0, 9.2));
	d = smin(d, ell(q - vec3(0, -6.0, 2.4), vec3(mix(5.5, 4.6, her), 5.4, 5.8)), 4.0);
	d = smin(d, ell(q - vec3(0, -9.4, 5.6), vec3(mix(2.5, 1.5, her), 1.8, 2.1)), 2.4);
	// The bridge and the tip of the nose.
	d = smin(d, cap(q, vec3(0, 0.6, 8.0), vec3(0, -3.0, 9.6), 0.9, 1.25), 1.1);
	d = smin(d, ell(m - vec3(1.3, -3.5, 8.5), vec3(0.8, 0.8, 1.0)), 0.5);
	d = smin(d, ell(m - vec3(7.5, -1.4, -1.0), vec3(1.0, 2.9, 1.9)), 0.6);
	return d * mix(1.08, 1.03, her);
}
struct Tones { vec3 deep, shade, mid, light; };
Tones pick(bool first, Tones a, Tones b) { if (first) return a; return b; }
Tones white() { return Tones(vec3(0.58, 0.67, 0.74), vec3(0.77, 0.83, 0.88), vec3(0.94, 0.96, 0.97), vec3(1)); }
Tones coral() { return Tones(vec3(0.55, 0.13, 0.1), vec3(0.74, 0.2, 0.15), vec3(0.93, 0.32, 0.23), vec3(1.0, 0.5, 0.4)); }
Tones gold() { return Tones(vec3(0.62, 0.36, 0.06), vec3(0.8, 0.5, 0.1), vec3(0.98, 0.7, 0.22), vec3(1.0, 0.83, 0.45)); }
Tones coal() { return Tones(vec3(0.04, 0.07, 0.09), vec3(0.07, 0.12, 0.15), vec3(0.14, 0.2, 0.24), vec3(0.34, 0.43, 0.49)); }
Tones kit() {
	if (her > 0.5) return Tones(vec3(0.23, 0.15, 0.49), vec3(0.32, 0.23, 0.64), vec3(0.44, 0.35, 0.8), vec3(0.58, 0.5, 0.92));
	return Tones(vec3(0.04, 0.27, 0.3), vec3(0.06, 0.37, 0.4), vec3(0.12, 0.53, 0.54), vec3(0.24, 0.67, 0.66));
}
Tones shorts() {
	if (her > 0.5) return Tones(vec3(0.12, 0.07, 0.3), vec3(0.17, 0.11, 0.4), vec3(0.26, 0.18, 0.55), vec3(0.37, 0.28, 0.69));
	return Tones(vec3(0.02, 0.14, 0.17), vec3(0.03, 0.2, 0.24), vec3(0.06, 0.3, 0.34), vec3(0.12, 0.42, 0.46));
}
Tones skin() { return Tones(vec3(0.69, 0.42, 0.31), vec3(0.85, 0.58, 0.44), vec3(0.965, 0.77, 0.62), vec3(1.0, 0.87, 0.75)); }
Tones hair() {
	if (her > 0.5) return Tones(vec3(0.16, 0.08, 0.06), vec3(0.24, 0.12, 0.09), vec3(0.36, 0.19, 0.13), vec3(0.53, 0.31, 0.21));
	return Tones(vec3(0.13, 0.09, 0.08), vec3(0.19, 0.13, 0.11), vec3(0.28, 0.2, 0.16), vec3(0.4, 0.3, 0.25));
}
void nearer(inout vec2 r, float d, float id) { if (d < r.x) r = vec2(d, id); }
// The colors of a place and how much it shines; the figure gives this.
Tones paints(vec3 p, float id);
float shines(float id);
vec3 colorAt(vec3 p, float id, vec3 eye, vec3 n, float open, vec3 sun) {
	float near = clamp(map(p + n * 4.0).x / 4.0, 0.0, 1.0);
	float d = dot(n, sun) * 0.95 + 0.1;
	d = mix(min(d, 0.04), d, open) - (1.0 - near) * 0.34;
	Tones c = paints(p, id);
	vec3 k = paint(d, c.deep, c.shade, c.mid, c.light);
	float shine = pow(max(dot(reflect(eye, n), sun), 0.0), 34.0) * open;
	k = mix(k, mix(c.light, vec3(1), 0.75), smoothstep(0.45, 0.62, shine) * shines(id));
#ifdef RIM
	// Light from the window behind runs along one edge.
	float edge = pow(1.0 - max(dot(n, -eye), 0.0), 3.0) * smoothstep(0.1, 0.6, n.x);
	k = mix(k, c.light, smoothstep(0.3, 0.42, edge) * 0.8);
#endif
#ifdef SIDE
	// The sky lights the edges that look up.
	float edge = pow(1.0 - max(dot(n, -eye), 0.0), 2.6) * smoothstep(0.1, 0.7, n.y) * open;
	k = mix(k, c.light, smoothstep(0.26, 0.4, edge) * 0.7);
#endif
	return k;
}
#ifdef SIDE
float hitY;   // how high the place is that was last seen
#endif
/** What a camera sees that looks down by `pitch` at height `aim` from `far` away, and the shadow on the ground. */
vec4 seen(vec2 s, float pitch, float far, vec3 sun, float ground, float aim) {
	vec3 ahead = vec3(0, -sin(pitch), cos(pitch)), up = vec3(0, cos(pitch), sin(pitch)), right = vec3(1, 0, 0);
#ifdef SIDE
	// From the right side, and a little from the front: what is ahead is on the right of the picture.
	ahead.xz = rot(YAW) * ahead.xz; up.xz = rot(YAW) * up.xz; right.xz = rot(YAW) * right.xz;
#endif
	vec3 o = vec3(0, aim, 0) - ahead * far, d = normalize(ahead * far + right * s.x + up * (s.y - aim * cos(pitch)));
	float go = max(far - 260.0, 1.0), t = -1.0, floor0 = ground > 0.0 && d.y < 0.0 ? -o.y / d.y : 1e6;
	vec2 hit = vec2(0);
	for (int i = 0; i < 230; i++) {
		hit = map(o + d * go);
		if (hit.x < 0.03) { t = go; break; }
		go += hit.x * 0.8;
		if (go > far + 260.0 || go > floor0) break;
	}
	vec3 p = o + d * (t > 0.0 ? t : floor0), n = vec3(0, 1, 0);
#ifdef SIDE
	hitY = p.y;
#endif
	if (t < 0.0 && ground <= 0.0) return vec4(0);
	if (t > 0.0) n = normal(p);
	vec3 root = p + n * 0.5, lamp = t > 0.0 ? sun : normalize(vec3(0.3, 0.9, -0.1));
	float open = 1.0, away = 0.5;
	for (int i = 0; i < 70; i++) {
		float h = map(root + lamp * away).x;
		if (h < 0.03) { open = 0.0; break; }
		away += h * 0.9;
		if (away > 230.0) break;
	}
	if (t > 0.0) return vec4(colorAt(p, hit.y, d, n, open, sun), 1);
	// The shadow fades before the picture ends.
	ground *= smoothstep(view.x + 1.0, view.x + 16.0, s.x);
#ifdef SIDE
	ground *= smoothstep(view.x + view.z - 1.0, view.x + view.z - 16.0, s.x);
#endif
	return vec4(vec3(0.03, 0.05, 0.1) * ground, ground) * (1.0 - open);
}
