// SPDX-License-Identifier: Apache-2.0
// You from the front, at ease on a scale, in the clothes of a sport. The body is made of cross-cuts:
// how wide and how deep it is at every height, so that its outline is that of a real person.
uniform vec3 thumb[2], palm[2];   // the way a thumb stands off the hand, and where the palm looks
uniform float curl0, curl1;       // how far the fingers of each hand are closed
const vec3 SUN = normalize(vec3(-0.5, 0.66, -0.66));
const vec2 OAR = vec2(39.0, -17.0);
#define SIZE mix(1.0, 0.93, her)
// The places in the trunk when it stands straight: the pelvis and the base of the neck.
#define HIPS 97.0
#define TOP 150.0

/** A smooth line through eleven values, read at `t` from 0 to 10. */
float curve(float t, float v[11]) {
	t = clamp(t, 0.0, 9.999);
	int i = int(t); float f = t - float(i);
	float a = v[max(i - 1, 0)], b = v[i], c = v[i + 1], d = v[min(i + 2, 10)];
	return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - d + f * (3.0 * (b - c) + d - a)));
}
/** How far a place is from a flat round cut of `w` wide and `d` deep. */
float cut(vec2 p, float w, float d) {
	vec2 r = vec2(w, d), q = abs(p) / r;
	float k = pow(pow(q.x, 2.3) + pow(q.y, 2.3), 1.0 / 2.3);
	float far = length(p);
	return far < 0.01 ? -min(w, d) : (k - 1.0) * far / max(k, 0.01);
}
/** A place in the trunk as if it stood straight: x to the right, y from the floor, z to the front. */
vec3 inTrunk(vec3 p) {
	vec3 b = into(p, hips, pelvisAxes) + vec3(0, HIPS, 0), c = into(p, top, chestAxes) + vec3(0, TOP, 0);
	return mix(b, c, smoothstep(101.0, 127.0, mix(b.y, c.y, 0.5)));
}
const float MAN_W[11] = float[11](13.6, 16.2, 16.5, 15.5, 14.5, 14.1, 14.6, 15.6, 16.3, 14.0, 7.0);
const float MAN_F[11] = float[11](7.0, 8.4, 8.9, 9.0, 8.8, 9.0, 10.0, 11.0, 11.0, 8.0, 4.2);
const float HER_W[11] = float[11](14.6, 17.9, 17.9, 15.9, 13.3, 12.3, 12.8, 13.8, 14.5, 12.6, 6.2);
const float HER_F[11] = float[11](7.0, 8.4, 8.9, 8.6, 8.0, 7.9, 8.6, 9.4, 9.3, 7.0, 3.8);
const float BACK[11] = float[11](9.0, 11.0, 10.6, 8.6, 7.4, 7.5, 8.6, 9.8, 10.4, 9.0, 5.6);
float trunk(vec3 q) {
	float t = (q.y - 78.0) / 7.5;
	float w = her > 0.5 ? curve(t, HER_W) : curve(t, MAN_W);
	float f = her > 0.5 ? curve(t, HER_F) : curve(t, MAN_F);
	float d = cut(q.xz, w, mix(curve(t, BACK), f, smoothstep(-3.0, 3.0, q.z))) * 0.85;
	d = smax(smax(d, q.y - 152.0, 5.0), 80.0 - q.y, 5.0);
	vec3 m = vec3(sqrt(q.x * q.x + 1.5), q.yz);
	// The chest: flat and wide for him, soft and small for her.
	if (her > 0.5) d = smin(d, ell(m - vec3(6.5, 132.2, 7.0), vec3(5.9, 6.0, 4.7)), 3.0);
	else d = smin(d, ell(m - vec3(7.4, 136.2, 7.2), vec3(7.4, 5.6, 4.4)), 4.5);
	// From the neck down to the shoulders.
	float wide = mix(15.4, 13.4, her);
	return smin(d, cap(m, vec3(2.4, 154.5, -2.2), vec3(wide, 147.2, -1.0), 3.9, mix(3.6, 2.9, her)), 5.5);
}
float throat(vec3 p) {
	float r = mix(5.6, 4.6, her);
	return cap(p, top - chestAxes[1] * 1.0 - chestAxes[2] * 1.2, headAt - headAxes[1] * 6.5 - headAxes[2] * 2.2, r + 0.5, r);
}
float upper(vec3 p, int i) {
	float k = mix(1.0, 0.82, her);
	float s = i == 0 ? 1.0 : -1.0;
	// The round of the shoulder ends in a point halfway the arm.
	float d = ell(into(p, sh[i], chestAxes) - vec3(s * 0.9, -0.9, 0.0), vec3(5.5, 7.0, 6.0) * mix(1.0, 0.86, her));
	return smin(d, limb(p, sh[i], el[i], 5.0 * k, 4.9 * k, 3.75 * k, 0.42), 4.0);
}
float fore(vec3 p, int i) {
	float k = mix(1.0, 0.84, her);
	return limb(p, el[i], wr[i], 3.75 * k, 4.35 * k, 2.55 * k, 0.24);
}
/** The front, the back and the outside of a leg between two joints. */
void legAxes(int i, vec3 a, vec3 b, out vec3 down, out vec3 front, out vec3 outer) {
	down = normalize(b - a);
	front = normalize(toe[i] - down * dot(toe[i], down));
	outer = cross(down, front); outer *= sign(outer.x) * (i == 0 ? 1.0 : -1.0);
}
const float THIGH[11] = float[11](8.9, 9.1, 9.1, 8.9, 8.5, 8.0, 7.4, 6.8, 6.3, 5.95, 5.7);
const float SHIN[11] = float[11](5.7, 5.3, 5.45, 5.7, 5.55, 4.95, 4.2, 3.55, 3.15, 3.05, 3.25);
float thighOf(vec3 p, int i) {
	vec3 down, front, outer; legAxes(i, hp[i], kn[i], down, front, outer);
	vec3 q = p - hp[i]; float long0 = length(kn[i] - hp[i]), y = dot(q, down), t = clamp(y / long0, 0.0, 1.0);
	vec2 s = vec2(dot(q, outer), dot(q, front));
	float r = curve(t * 10.0, THIGH) * mix(1.0, 0.98, her);
	// The thigh bends out a little at the outside and is fuller high on the inside.
	s.x -= 0.9 * sin(t * 3.14) - 0.5 * smoothstep(0.35, 0.0, t);
	s.y -= 1.0 * sin(t * 3.14);
	float d = length(vec3(s.x, s.y * 0.96, y - t * long0)) - r;
	// The drop-shaped muscle on the inside above the knee, and the kneecap.
	vec3 drop0 = hp[i] + down * long0 * 0.83 - outer * 2.5 + front * 2.2;
	d = smin(d, cap(p, drop0 - down * 5.0, drop0 + down * 1.5, 3.0, 3.1), 3.5);
	return smin(d, ell(vec3(s.x, s.y - 3.4, y - long0 + 0.5), vec3(3.1, 2.9, 3.6)), 3.0);
}
float shinOf(vec3 p, int i) {
	vec3 down, front, outer; legAxes(i, kn[i], an[i], down, front, outer);
	vec3 q = p - kn[i]; float long0 = length(an[i] - kn[i]), y = dot(q, down), t = clamp(y / long0, 0.0, 1.0);
	vec2 s = vec2(dot(q, outer), dot(q, front));
	float d = length(vec3(s.x, s.y + 0.7 * sin(t * 3.14), y - t * long0)) - curve(t * 10.0, SHIN) * mix(1.0, 0.95, her);
	// The calf has two bellies; the one on the inside sits lower.
	vec3 c = kn[i] - front * 2.0;
	d = smin(d, cap(p, c + down * 6.0 + outer * 1.9, c + down * 15.0 + outer * 1.5, 3.9, 2.9), 3.5);
	d = smin(d, cap(p, c + down * 7.0 - outer * 2.1, c + down * 18.0 - outer * 1.5, 4.0, 2.9), 3.5);
	// The bones on both sides of the ankle: the inner one is higher.
	d = smin(d, length(p - an[i] - outer * 2.7 + down * 0.1) - 1.15, 2.4);
	return smin(d, length(p - an[i] + outer * 2.7 + down * 1.3) - 1.2, 2.4);
}
// An open hand with four fingers and a thumb, that bend as far as the hand is closed.
float handAt(vec3 p, int i) {
	float k = mix(0.98, 0.9, her), c = i == 0 ? curl0 : curl1;
	vec3 q = p - wr[i];
	q = vec3(dot(q, thumb[i]), dot(q, hand[i]), dot(q, palm[i])) / k;
	float d = cap(q, vec3(0, -3, 0), vec3(0, 1.5, 0), 2.45, 2.5);
	d = smin(d, box3(q - vec3(-0.1, 5.3, 0.1 + 0.05 * q.x * q.x), vec3(4.0, 4.5, 1.55), 1.5), 2.0);
	d = smin(d, ell(q - vec3(2.7, 3.4, 1.0), vec3(1.9, 3.5, 1.6)), 1.4);
	float f = 1e3;
	for (int j = 0; j < 4; j++) {
		float u = float(j), long0 = j == 1 ? 1.0 : j == 2 ? 0.95 : j == 0 ? 0.9 : 0.74;
		float b0 = mix(0.1, 1.1, c) + 0.06 * u, b1 = b0 + mix(0.15, 1.7, c), b2 = b1 + mix(0.1, 1.0, c);
		vec3 a = vec3(2.95 - 1.95 * u, 9.2 - 0.35 * abs(u - 1.0), 0.1);
		vec3 b = a + long0 * 4.5 * vec3(-0.02 * (u - 1.5), cos(b0), sin(b0));
		vec3 e = b + long0 * 2.9 * vec3(0, cos(b1), sin(b1)), g = e + long0 * 2.0 * vec3(0, cos(b2), sin(b2));
		f = min(f, min(min(cap(q, a, b, 1.06, 0.98), cap(q, b, e, 0.98, 0.9)), cap(q, e, g, 0.9, 0.78)));
	}
	d = smin(d, f, 0.55);
	vec3 a = vec3(3.5, 3.6, 1.0), b = a + mix(vec3(1.5, 3.2, 0.8), vec3(0.4, 1.9, 3.0), c), e = b + mix(vec3(0.2, 2.9, 0.6), vec3(-1.4, 1.6, 2.2), c);
	return smin(d, min(cap(q, a, b, 1.4, 1.12), cap(q, b, e, 1.12, 0.86)), 0.9) * k;
}
// A bare foot with five toes.
float footAt(vec3 p, int i) {
	vec3 q = inFoot(p, i); q.x *= i == 0 ? 1.0 : -1.0;
	float d = ell(q - vec3(0, -3.9, -3.0), vec3(3.3, 3.5, 4.2));
	d = smin(d, cap(q, vec3(-0.3, -0.6, 0.5), vec3(-0.2, -4.9, 9.5), 3.3, 2.3), 3.0);
	d = smin(d, ell(q - vec3(0.3, -5.5, 10.0), vec3(4.7, 1.9, 6.0)), 2.6);
	float f = 1e3;
	for (int j = 0; j < 5; j++) {
		float u = float(j);
		vec3 a = vec3(-2.9 + 1.72 * u, -5.8, 14.2 - 0.34 * u * u), b = a + vec3(0.05 * u, -0.35, 3.4 - 0.36 * u);
		f = min(f, cap(q, a, b, j == 0 ? 1.5 : 1.05, j == 0 ? 1.4 : 0.9));
	}
	return smax(smin(d, f, 0.6), -q.y - 7.4, 0.5);
}
/** The sole has the outline of the shoe, `thick` high, and stands `out` a little. */
float soleOf(vec3 p, int i, float thick, float out0) {
	vec3 q = inFoot(p, i);
	float d = shoe(p + sole[i] * (max(q.y, -5.2) - q.y), i) - out0, low = -9.5 + 1.3 * smoothstep(12.0, 21.0, q.z);
	return smax(d, abs(q.y - low - thick * 0.5) - thick * 0.5, 0.6);
}
// The head: eyes at the height of 0, the face at the front.
#define HEAD mix(1.1, 1.09, her)
vec3 atHead(vec3 p) { return into(p, headAt, headAxes) / HEAD; }
float headOf(vec3 q) {
	vec3 m = vec3(sqrt(q.x * q.x + 0.05), q.yz);
	float d = ell(q - vec3(0, 3.0, -1.2), vec3(7.5, 9.1, 9.3));
	d = smin(d, ell(q - vec3(0, -2.4, 1.3), vec3(mix(6.7, 6.4, her), 8.0, 6.9)), 2.0);
	// The jaw runs from under the ear to the chin.
	d = smin(d, cap(m, vec3(mix(5.0, 4.3, her), mix(-5.2, -4.6, her), 0.6), vec3(mix(1.7, 1.0, her), mix(-9.7, -9.4, her), 5.6), mix(1.7, 1.5, her), mix(1.75, 1.5, her)), 2.6);
	d = smin(d, ell(m - vec3(4.3, -2.3, 4.5), vec3(2.4, 2.0, 2.5)), 2.0);
	// The eyes lie deeper than the brows.
	d = smax(d, -ell(m - vec3(3.25, 0.0, 10.0), vec3(2.5, 1.5, 2.3)), 1.6);
	d = smin(d, ell(m - vec3(3.2, -0.05, 6.0), vec3(1.95, 1.6, 1.75)), 0.5);
	d = smin(d, cap(q, vec3(0, 1.0, 7.5), vec3(0, -2.9, 9.4), 0.75, 1.15), 1.3);
	d = smin(d, ell(m - vec3(1.15, -3.3, 8.2), vec3(0.85, 0.75, 1.0)), 0.6);
	d = smin(d, ell(q - vec3(0, -6.25, 7.5), vec3(2.3, 1.15, 0.95)), 0.9);
	// The ears.
	vec3 e = m - vec3(7.0, -0.9, -1.4); e.xz = rot(0.7) * e.xz;
	float ear = ell(e - vec3(0.1, 0, 0), vec3(0.9, 2.8, 1.8));
	ear = smax(ear, -ell(e - vec3(1.1, 0.3, 0.3), vec3(0.8, 1.7, 1.1)), 0.4);
	return smin(d, ear, 0.5);
}
/** Above this height there is hair, all around the head. */
float hairline(vec3 q) {
	float x = abs(q.x);
	float ahead = mix(7.2, 7.5, her) - 0.035 * x * x + mix(0.5 * sin(q.x * 0.9 + 0.6), 0.0, her);
	float beside = mix(mix(-7.0, -2.2, smoothstep(-5.0, -1.0, q.z)), 1.8, smoothstep(0.8, -0.3, abs(q.z + 1.2) - 1.9) * (1.0 - her * 0.5));
	return mix(beside, ahead, smoothstep(1.6, 5.2, q.z));
}
/** Hair on the head itself: short and combed up for him, tied back for her. */
float hairOf(vec3 q) {
	float d, line = q.y - hairline(q);
	if (her > 0.5) {
		d = ell(q - vec3(0, 3.0, -1.3), vec3(7.95, 9.75, 9.8));
		// From the parting the hair runs to the back.
		float part = q.x + 2.2;
		d += 0.32 * exp(-part * part * 3.0) * smoothstep(-2.0, 3.0, q.z);
		d += 0.1 * sin(atan(q.y - 1.0, abs(part) + 0.6) * 17.0) * smoothstep(9.0, 4.0, q.z);
	} else {
		d = ell(q - vec3(0, 3.0, -1.3), vec3(8.0, 9.6, 9.8));
		// It is combed from the parting on the left of the picture up and to the right.
		d = smin(d, cap(q, vec3(-3.6, 9.4, 5.2), vec3(4.2, 9.9, 4.6), 1.5, 2.2), 3.5);
		d = smin(d, cap(q, vec3(-3.4, 10.6, 0.0), vec3(3.6, 11.0, 0.0), 1.6, 1.9), 3.5);
		float comb = atan(q.y - 3.0, q.x + 9.0);
		d += (0.13 * sin(comb * 34.0 + q.z * 0.5) + 0.08 * sin(comb * 61.0 - q.z * 0.8)) * smoothstep(5.5, 8.5, q.y);
	}
	return smax(d, -line, mix(0.6, 0.35, her));
}
/** Her tail of hair, over the shoulder on the left of the picture. */
float tailOf(vec3 q) {
	float d = cap(q, vec3(-4.5, -2.5, -8.0), vec3(-8.6, -10.0, -3.0), 1.9, 2.3);
	d = smin(d, cap(q, vec3(-8.6, -10.0, -3.0), vec3(-9.4, -18.0, 5.6), 2.3, 2.7), 3.0);
	d = smin(d, cap(q, vec3(-9.4, -18.0, 5.6), vec3(-8.0, -31.0, 8.6), 2.7, 0.5), 3.0);
	return d + 0.14 * sin(q.x * 3.0 + q.z * 1.2 + 0.25 * q.y);
}
float scaleOf(vec3 p) { return box3(p - vec3(0, -6.6, -6.0), vec3(33.0, 6.4, 21.0), 3.4); }
float oar(vec3 p) { return cap(p, vec3(OAR.x, -11, OAR.y), vec3(OAR.x, 172, OAR.y), 1.75, 1.75); }
float blade(vec3 p) {
	vec3 q = p - vec3(OAR.x, 192, OAR.y);
	q.z += 0.004 * q.y * q.y;
	float half0 = mix(2.0, 11.0, smoothstep(-25.0, -6.0, q.y));
	vec3 b = vec3(abs(q.x + 1.5) - half0, abs(q.y) - 24.0, abs(q.z) - 0.5) + 0.8;
	return (length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0) - 0.8) * 0.8;
}
/** The helmet that you carry: a place in it, with its front ahead. */
vec3 inHelmet(vec3 p) {
	vec3 q = p - vec3(-25.5, 106.5, -10.0);
	q.z = -q.z;
	q.xz = rot(0.3) * q.xz; q.xy = rot(-0.1) * q.xy; q.yz = rot(0.14) * q.yz;
	return q / 1.12;
}
/** Where a sleeveless shirt is open: at the arms and at the neck. `q` is a place in the trunk. */
float openArm(vec3 q) { return length(vec2(abs(q.x) - mix(19.4, 17.3, her), (q.y - 142.5) * 0.62)) - mix(7.3, 6.8, her); }
float openNeck(vec3 q, float r) { return length(vec2(q.x, (q.y - 155.0) * 1.05)) - r; }
/** Cloth that hangs and pulls: soft folds, most of them where the body bends. */
float folds(vec3 q, float loose) {
	float side = smoothstep(4.0, -14.0, q.x);
	float a = sin(q.y * 0.62 + q.x * 0.24 + 1.1 * sin(q.x * 0.21)) * exp(-pow((q.y - 111.0) / 9.0, 2.0)) * mix(0.35, 1.0, side);
	float b = sin(q.x * 0.55 - q.y * 0.2 + 0.8) * exp(-pow((q.y - 124.0) / 9.0, 2.0)) * 0.35;
	return loose * (0.42 * a + 0.3 * b);
}
/** The loose leg of running shorts. */
float shortLeg(vec3 p, int i) {
	vec3 down, front, outer; legAxes(i, hp[i], kn[i], down, front, outer);
	vec3 q = p - hp[i]; float y = dot(q, down), e = mix(21.5, 17.0, her);
	vec2 s = vec2(dot(q, outer) - 0.6, dot(q, front) - 0.8);
	float t = clamp(y / e, 0.0, 1.0), r = mix(mix(9.3, 9.6, her), mix(10.2, 10.6, her), t) + 0.75 * min(y, 0.0);
	float wave = 0.32 * sin(atan(s.x, s.y) * 6.0 + 0.7) * smoothstep(0.2, 1.0, t);
	return smax((length(s) - r + wave) * 0.9, y - e, 0.5);
}
vec2 map(vec3 p0) {
	float size0 = SIZE;
	vec2 r = vec2(scaleOf(p0), 18.0);
	nearer(r, box3(p0 - vec3(0, -0.4, -6.0), vec3(28.0, 0.5, 17.0), 0.5), 19.0);
#if OUTFIT == 3
	nearer(r, oar(p0), 20.0); nearer(r, blade(p0), 21.0);
#endif
	vec3 p = p0 / size0;
	float around = (length((p - vec3(0, 94, 0)) / vec3(0.5, 1.12, 0.5)) * 0.5 - 51.0) * size0;
	if (around > 8.0) { r.x = min(r.x, around); return r; }
	r.x /= size0;
	vec3 q = inTrunk(p), b = into(p, hips, pelvisAxes), h = atHead(p);
	float t = trunk(q), arms = 1e5, legs = 1e5, both = 1e5, sleeve = 1e5, tights = 1e5, loose = 1e5, tops = 1e5;
	float x = abs(q.x);
	// The collar bones.
	float bones = cap(vec3(x, q.yz), vec3(1.9, 148.4, mix(4.4, 3.8, her)), vec3(mix(13.6, 12.0, her), 149.6, 1.6), 0.95, 0.9);
#if OUTFIT == 2
	if (her < 0.5 && q.z > 0.0) {
		// The middle line and the edges of the belly, hardly to be seen.
		float mid = length(vec2(x, max(q.y - 136.0, 0.0) + max(108.0 - q.y, 0.0)));
		float side = length(vec2(x - 6.8 - 0.06 * (q.y - 112.0), max(q.y - 125.0, 0.0) + max(104.0 - q.y, 0.0)));
		float rows = 1e3;
		for (int j = 0; j < 3; j++) rows = min(rows, length(vec2(max(x - 4.4, 0.0), q.y - 124.5 + 5.6 * float(j) + 0.1 * x)));
		t += 0.36 * exp(-mid * mid * 0.6) + 0.24 * exp(-side * side * 0.35) + 0.18 * exp(-rows * rows * 0.9);
	}
#endif
	for (int i = 0; i < 2; i++) {
		float one = upper(p, i), two = thighOf(p, i), low = shinOf(p, i), wrist = smin(fore(p, i), handAt(p, i), 1.6);
		tops = min(tops, one);
		arms = min(arms, smin(one, wrist, 2.0));
		both = min(both, two);
		legs = min(legs, smin(two, low, 3.0));
		float s = along(p, hp[i], kn[i]), a = along(p, sh[i], el[i]);
#if OUTFIT == 0
		// A sleeve that stands a little off the arm.
		float wave = 0.16 * sin(a * 24.0 + 2.0 * dot(p, chestAxes[0]) * 0.3);
		sleeve = min(sleeve, smax(one - 0.75 - wave * smoothstep(0.1, 0.4, a), (a - 0.62) * 30.0, 0.5));
		tights = min(tights, smax(two - 0.45, (s - 0.74) * 43.0, 0.4));
		nearer(r, smax(low - 0.4, (along(p, an[i], kn[i]) - 0.4) * 42.0, 0.4), 10.0);
		nearer(r, shoe(p, i), 11.0); nearer(r, soleOf(p, i, 1.6, 0.25), 12.0);
#elif OUTFIT == 1
		loose = min(loose, shortLeg(p, i));
		nearer(r, smax(low - 0.4, (along(p, an[i], kn[i]) - 0.2) * 42.0, 0.4), 10.0);
		nearer(r, shoe(p, i), 11.0); nearer(r, soleOf(p, i, 3.0, 0.5), 12.0);
#elif OUTFIT == 2
		if (her < 0.5) tights = min(tights, smax(two - 0.4, (s - 0.66) * 43.0, 0.4));
		legs = smin(legs, footAt(p, i), 1.6);
#else
		tights = min(tights, smax(two - 0.45, (s - 0.66) * 43.0, 0.4));
		nearer(r, smax(low - 0.4, (along(p, an[i], kn[i]) - 0.2) * 42.0, 0.4), 10.0);
		nearer(r, shoe(p, i), 11.0); nearer(r, soleOf(p, i, 3.0, 0.5), 12.0);
#endif
	}
	float n = throat(p), face0 = headOf(h) * HEAD;
	// The two cords of the neck that come together between the collar bones.
	vec3 cord = into(p, headAt, headAxes);
	n = smin(n, cap(vec3(x, q.yz), vec3(1.5, 148.6, 4.2), vec3(mix(5.4, 4.2, her), 159.5, 0.2), 1.0, mix(1.4, 1.1, her)), 2.0);
	float skinT = smin(t, bones, 2.2);
	// The shoulders grow out of the chest; a hand only lies on the hip.
	float body = smin(smin(smin(smin(skinT, n, 3.5), tops, 4.5), legs, 3.0), arms, 0.4);
	nearer(r, smin(body, face0, 1.2), face0 < body ? 3.0 : 2.0);
	// The clothes. Between the legs they are one smooth piece; around the shoulders they follow the skin.
	float shell = smin(smin(skinT, n, 3.5), smax(tops, 135.0 - q.y, 3.0), 4.5);
	float waist = b.y - 5.0, seat = smin(t, both, 6.0);
#if OUTFIT == 0
	float pants = smin(t - 0.4, tights, 5.0);
	// The jersey goes over the shorts and ends in a collar that stands up around the neck.
	float shirt = smin(min(smin(t, n, 3.0), pants + 0.3), smax(tops, 138.0 - q.y, 3.0), 6.0) - 0.9 - folds(q, 0.8);
	shirt = smax(shirt, -b.y - 1.5, 0.5);
	shirt = smin(smax(shirt, q.y - 154.6 + 0.22 * q.z, 0.5), sleeve, 1.5);
	nearer(r, shirt, 1.0);
	nearer(r, smax(pants, waist, 0.6), 5.0);
	vec3 e = inHelmet(p);
	nearer(r, helmetIn(e) * 1.12, 6.0);
#elif OUTFIT == 1
	float pants = smin(smax(smin(t, both, 8.0) - 0.9, -b.y - 17.0, 1.0), loose, 4.0);
	// The shirt hangs loose over the shorts.
	float shirt = smin(shell - 1.0, smax(pants - 0.5, q.y - 112.0, 6.0), 5.0) - folds(q, 1.0);
	shirt = smax(shirt, min(x - mix(18.0, 16.2, her), q.y - 128.0), 0.5);
	shirt = smax(smax(shirt, -openArm(q), 0.5), -openNeck(q, 9.6), 0.5);
	nearer(r, smax(shirt, -b.y - 2.5 + 0.35 * sin(q.x * 0.5), 0.5), 1.0);
	nearer(r, smax(pants, waist, 0.5), 5.0);
#elif OUTFIT == 2
	if (her > 0.5) {
		float suit = smax(smax(smin(shell, both, 3.0) - 0.45, -openArm(q) - 0.5, 0.4), -openNeck(q, 11.0), 0.4);
		suit = smax(suit, min(x - 16.5, q.y - 128.0), 0.4);
		vec3 h0 = vec3(abs(b.x), b.yz);
		nearer(r, smax(suit, (-15.5 + 0.034 * h0.x * h0.x - h0.y) * 0.75, 0.5), 1.0);
	} else nearer(r, smax(smin(t - 0.4, tights, 5.0), waist + 2.0, 0.5), 5.0);
#else
	float suit = smax(smax(shell - 0.7 - folds(q, 0.45), -openArm(q), 0.5), -openNeck(q, 9.6), 0.5);
	suit = smax(suit, min(x - mix(18.0, 16.2, her), q.y - 128.0), 0.5);
	nearer(r, smin(suit, tights, 5.0), 1.0);
#endif
	// What is on the head.
#if OUTFIT == 2
	float swimCap = ell(h - vec3(0, 3.1, -1.2), vec3(8.05, 9.7, 9.9));
	nearer(r, smax(swimCap, -(h.y - mix(-3.5, 4.3, smoothstep(0.0, 6.0, h.z)) + 0.02 * h.x * h.x), 0.5) * HEAD, 6.0);
	// The goggles are pushed up.
	vec3 g = h - vec3(0, 7.5, 0.0); g.yz = rot(-0.42) * g.yz; g.x = abs(g.x);
	nearer(r, ell(g - vec3(3.5, 0.0, 8.5), vec3(2.9, 2.0, 1.5)) * HEAD, 4.0);
	nearer(r, smax(ell(g - vec3(3.5, 0.0, 8.0), vec3(3.55, 2.65, 1.6)), g.z - 9.0, 0.3) * HEAD, 8.0);
	nearer(r, min(smax(max(swimCap - 0.4, max(h.z - 6.5, 6.0 - abs(h.x))), abs(h.y - 4.1 - 0.45 * h.z) - 0.55, 0.2), cap(g, vec3(0, 0.3, 9.4), vec3(1.4, 0.2, 9.2), 0.42, 0.42)) * HEAD, 7.0);
#else
	#if OUTFIT == 1
	// The cap sits high on the forehead, so that you see the eyes.
	vec3 worn = h - vec3(0, 1.9, -0.3); worn.yz = rot(-0.1) * worn.yz;
	nearer(r, smax(hairOf(h), worn.y - 2.4 + 0.1 * worn.z, 0.3) * HEAD * 0.9, 13.0);
	nearer(r, capOn(worn) * HEAD, 6.0);
	#else
	nearer(r, hairOf(h) * HEAD * 0.9, 13.0);
	#endif
	if (her > 0.5) {
		nearer(r, tailOf(h) * HEAD * 0.9, 13.0);
		nearer(r, cap(h, vec3(-7.3, -8.0, -4.6), vec3(-8.0, -9.2, -3.7), 2.75, 2.8) * HEAD, 14.0);
	}
#endif
	// A watch with a bright face, on the back of the wrist.
	vec3 w = mix(el[0], wr[0], 0.87), y = normalize(wr[0] - el[0]);
	nearer(r, max(fore(p, 0) - 0.7, abs(dot(p - w, y)) - 1.2), 15.0);
	vec3 z = normalize(-palm[0] - y * dot(-palm[0], y)), g0 = p - w - z * mix(2.9, 2.5, her);
	nearer(r, box3(vec3(dot(g0, cross(y, z)), dot(g0, y), dot(g0, z)), vec3(2.1, 2.4, 0.9), 0.7), 16.0);
	r.x *= size0;
	return r;
}
Tones plum() { return Tones(vec3(0.5, 0.2, 0.17), vec3(0.55, 0.24, 0.2), vec3(0.6, 0.27, 0.22), vec3(0.64, 0.3, 0.25)); }
Tones flat0(vec3 c) { return Tones(c * 0.72, c * 0.86, c, mix(c, vec3(1), 0.12)); }
Tones blush(Tones a, float k) {
	vec3 c = vec3(0.93, 0.42, 0.34);
	return Tones(mix(a.deep, c * 0.68, k), mix(a.shade, c * 0.85, k), mix(a.mid, c, k), mix(a.light, c * 1.1, k));
}
/** The face: eyes that look at you, brows and a smile. */
Tones faceInk(vec3 q) {
	if (q.z < 3.0) return blush(skin(), 0.28 * smoothstep(6.6, 7.6, abs(q.x)));
	vec2 e = vec2(abs(q.x) - 3.25, q.y + 0.1);
	float way = sign(q.x);
	float lid = mix(1.1, 1.22, her) * (1.0 - pow(abs(e.x + 0.1) / 1.95, 2.2)), low = -0.72 * (1.0 - pow(abs(e.x) / 1.9, 2.0));
	// The lashes: a dark line over the eye that runs on past its corner.
	float lash = mix(0.3, 0.42, her) * smoothstep(-2.3, 0.6, e.x);
	if (abs(e.x - 0.15) < mix(2.0, 2.2, her) && e.y > lid && e.y < lid + lash && e.y > -0.5) return flat0(vec3(0.16, 0.09, 0.08));
	if (abs(e.x) < 1.9 && e.y < lid && e.y > low) {
		vec2 look0 = vec2(q.x - way * 3.25 - 0.05, q.y - 0.12);
		if (length(look0 - vec2(-0.32, 0.36)) < 0.3) return flat0(vec3(1));
		float far = length(look0);
		if (far < 0.5) return flat0(vec3(0.07, 0.05, 0.05));
		if (far < 1.02) return flat0(mix(vec3(0.25, 0.42, 0.44), vec3(0.42, 0.25, 0.15), her) * (far > 0.84 ? 0.6 : 1.0));
		return flat0(vec3(0.97, 0.96, 0.95) * (e.y > lid - 0.35 ? 0.86 : 1.0));
	}
	// The brows.
	float arch = mix(2.75, 2.95, her) + 0.1 * e.x - mix(0.11, 0.16, her) * e.x * e.x;
	float thick = mix(0.46, 0.3, her) * smoothstep(2.7, 0.6, e.x) * smoothstep(-2.5, -1.6, e.x) + 0.02;
	if (abs(q.y - arch) < thick && abs(e.x) < 2.6) return hair();
	// The mouth: a closed smile with a dimple at both ends.
	float m = abs(q.x), line = -6.35 + 0.105 * q.x * q.x;
	if (m < 2.75 && abs(q.y - line) < 0.17 + 0.05 * smoothstep(2.0, 2.7, m)) return plum();
	float up = line + (0.5 - 0.16 * exp(-q.x * q.x * 6.0)) * (1.0 - pow(m / 2.6, 2.0)), down0 = line - 0.78 * (1.0 - pow(m / 2.1, 2.0));
	if (m < 2.6 && q.y > down0 && q.y < up) return Tones(vec3(0.62, 0.29, 0.25), vec3(0.74, 0.37, 0.32), mix(vec3(0.87, 0.52, 0.45), vec3(0.85, 0.38, 0.38), her), mix(vec3(0.93, 0.62, 0.54), vec3(0.93, 0.5, 0.48), her));
	// A little red on the cheeks and the nose.
	float red = 0.3 * smoothstep(3.0, 0.4, length(vec2(m - 4.5, (q.y + 2.9) * 1.25))) + 0.16 * smoothstep(1.9, 0.5, length(q.xy - vec2(0, -3.0)));
	return blush(skin(), red);
}
Tones paints(vec3 p0, float id) {
	vec3 p = p0 / SIZE;
	vec3 c = inTrunk(p), b = into(p, hips, pelvisAxes), q = atHead(p);
	int i = length(p - mix(kn[0], an[0], clamp(along(p, kn[0], an[0]), -1.0, 1.1))) < length(p - mix(kn[1], an[1], clamp(along(p, kn[1], an[1]), -1.0, 1.1))) ? 0 : 1;
	if (id == 20.0) return pick(p0.y < 52.0 && p0.y > 36.0, white(), coal());
	if (id == 21.0) return pick(abs(p0.y - 190.0) < 5.5, white(), coral());
	if (id == 18.0) {
		if (p0.z < -24.0) {
			vec2 e = p0.xy - vec2(0, -11.6); float far = length(e), way = atan(e.x, e.y);
			if (far < 8.6 && e.y > 0.0) {
				if (far > 6.2 && far < 7.9 && abs(fract(way * 3.1831 + 0.5) - 0.5) < 0.1) return coal();
				return white();
			}
			if (far < 9.4 && e.y > -0.8) return shorts();
		}
		return coal();
	}
	if (id == 19.0) return pick(abs(fract(p0.x * 0.25) - 0.5) < 0.12, coal(), shorts());
	if (id == 15.0 || id == 7.0 || id == 8.0) return coal();
	if (id == 16.0) {
		vec3 w = mix(el[0], wr[0], 0.87), y = normalize(wr[0] - el[0]), z = normalize(-palm[0] - y * dot(-palm[0], y));
		vec3 g = vec3(dot(p - w, cross(y, z)), dot(p - w, y), dot(p - w, z));
		return pick(abs(g.y) < 1.7 && abs(g.x) < 1.45 && g.z > 3.0, gold(), coal());
	}
	if (id == 14.0) return gold();
	if (id == 13.0) return hair();
	if (id == 3.0) return faceInk(q);
	float s = along(p, hp[i], kn[i]), a = along(p, an[i], kn[i]);
#if OUTFIT == 0
	if (id == 6.0) return helmetPaint(inHelmet(p));
	if (id == 11.0 || id == 12.0) {
		vec3 f = inFoot(p, i);
		if (id == 12.0) return coal();
		if (f.z > 3.0 && f.z < 12.5 && abs(fract((f.z - 3.0) * 0.28) - 0.5) < 0.22 && f.y > -5.0) return white();
		return coral();
	}
	if (id == 10.0) return pick(a > 0.31 && a < 0.335, gold(), pick(a > 0.235 && a < 0.29, kit(), white()));
	if (id == 5.0) return pick(s > 0.695, kit(), pick(s > 0.675, white(), shorts()));
	if (id == 1.0) {
		float x = abs(c.x);
		for (int j = 0; j < 2; j++) {
			float u = along(p, sh[j], el[j]);
			if (u > 0.1 && upper(p, j) < 1.5 && x > mix(16.2, 14.3, her)) return pick(u > 0.5, white(), pick(u > 0.465, gold(), kit()));
		}
		if (throat(p) < 3.2 && c.y + 0.2 * c.z > 151.4) return shorts();
		if (c.z > 0.0 && x < 0.34) return shorts();
		if (c.y < 128.5 && c.y > 121.5) return white();
		if (c.y < 121.5 && c.y > 120.0) return gold();
		if (b.y < -0.7) return white();
		return kit();
	}
#elif OUTFIT == 2
	if (id == 4.0) return Tones(vec3(0.05, 0.25, 0.42), vec3(0.08, 0.36, 0.56), vec3(0.16, 0.52, 0.74), vec3(0.5, 0.78, 0.9));
	if (id == 6.0) return pick(abs(q.x) < 1.25, white(), gold());
	if (id == 5.0) {
		if (b.y > -0.2) return kit();
		if (abs(b.x) < 1.9 && b.z > 0.0 && b.y > -6.0 && abs(abs(b.x) - 0.35 - 0.22 * (-0.2 - b.y)) < 0.34) return white();
		if (s > 0.625) return kit();
		return pick(abs(b.z + 0.5) < 2.6 && abs(b.x) > 12.0, white(), shorts());
	}
	if (id == 1.0) {
		if (c.y < 128.5 && c.y > 123.5) return white();
		if (c.y < 123.5 && c.y > 122.2) return gold();
		if (openNeck(c, 11.0) < 0.8 || openArm(c) < 0.3) return shorts();
		return kit();
	}
#else
	#if OUTFIT == 1
	if (id == 6.0) { q -= vec3(0, 1.9, -0.3); q.yz = rot(-0.1) * q.yz; return capPaint(q); }
	#endif
	if (id == 11.0) {
		vec3 f = inFoot(p, i);
		if (f.z > 2.0 && f.z < 9.0 && abs(f.x) < 2.3 && abs(fract(f.z * 0.55 + abs(f.x) * 0.16) - 0.5) < 0.2) return white();
	}
	if (id == 11.0 || id == 12.0) return trainerInk(p, id);
	if (id == 10.0) return pick(a > 0.14 && a < 0.17, kit(), white());
	#if OUTFIT == 1
	if (id == 5.0) {
		if (abs(b.x) > 12.0 && abs(b.z + 0.5) < 2.6 && b.y < 3.0) return white();
		return pick(s > mix(0.465, 0.365, her), kit(), shorts());
	}
	#endif
	if (id == 1.0) {
	#if OUTFIT == 3
		if (s > 0.6 && c.y < 90.0) return pick(s > 0.62, kit(), white());
		if (b.y < 4.5) return pick(abs(b.x) > 12.0 && abs(b.z + 0.5) < 2.6, white(), shorts());
		if (b.y < 5.5) return white();
	#endif
		if (openArm(c) < 0.9) return shorts();
		if (openNeck(c, 9.6) < 1.3) return white();
		if (c.y < 128.5 && c.y > 121.5) return white();
		if (c.y < 121.5 && c.y > 120.0) return gold();
		return kit();
	}
#endif
#if OUTFIT == 2
	if (her < 0.5) {
		float spot = length(vec2(abs(c.x) - 8.9, c.y - 133.6));
		if (c.z > 0.0 && spot < 1.0) return Tones(vec3(0.58, 0.3, 0.23), vec3(0.72, 0.42, 0.33), vec3(0.83, 0.55, 0.44), vec3(0.88, 0.62, 0.5));
		if (c.z > 0.0 && length(vec2(c.x, (c.y - 108.5) * 0.7)) < 0.6) return Tones(vec3(0.5, 0.26, 0.2), vec3(0.58, 0.32, 0.25), vec3(0.66, 0.4, 0.31), vec3(0.7, 0.44, 0.35));
	}
#endif
	// Knees, elbows and knuckles are a little redder.
	float red = 0.0;
	for (int j = 0; j < 2; j++) {
		red = max(red, 0.11 * smoothstep(7.0, 2.0, length(p - kn[j] - toe[j] * 5.0)));
		red = max(red, 0.18 * smoothstep(5.5, 2.0, length(p - el[j])));
		red = max(red, 0.16 * smoothstep(5.0, 1.0, length(p - wr[j] - hand[j] * 10.0)));
	}
	return blush(skin(), red);
}
float shines(float id) {
	if (id == 4.0) return 1.0;
	if (id == 6.0 || id == 16.0 || id == 18.0 || id == 21.0) return 0.55;
	if (id == 13.0) return 0.35;
	return id == 11.0 ? 0.3 : 0.0;
}
/** Soft light: the tones run into each other, and it is darker where things are close together. */
vec3 colorAt(vec3 p, float id, vec3 eye, vec3 n, float open, vec3 sun) {
	float shut = 0.0, weight = 0.5;
	for (int i = 1; i < 5; i++) {
		float far = 1.3 * float(i) * float(i) * 0.7;
		shut += (far - map(p + n * far).x) / far * weight; weight *= 0.7;
	}
	shut = clamp(shut, 0.0, 1.0);
	float d = dot(n, sun);
	d = mix(min(d, 0.0) * 0.8 - 0.06, d, open) - shut * 0.3;
	Tones c = paints(p, id);
	vec3 k = mix(c.deep, c.shade, smoothstep(-0.62, -0.1, d));
	k = mix(k, c.mid, smoothstep(-0.04, 0.42, d));
	k = mix(k, c.light, smoothstep(0.52, 1.0, d) * 0.9);
	float shine = pow(max(dot(reflect(eye, n), sun), 0.0), 30.0) * open;
	k = mix(k, mix(c.light, vec3(1), 0.75), smoothstep(0.3, 0.75, shine) * shines(id));
	// Light from the window behind runs along one edge.
	float edge = pow(1.0 - max(dot(n, -eye), 0.0), 3.0) * smoothstep(0.1, 0.7, n.x);
	return mix(k, c.light, smoothstep(0.2, 0.6, edge) * 0.6);
}
/** How much of the sun gets to a place, with soft edges. */
float sunAt(vec3 root, vec3 sun) {
	float open = 1.0, away = 0.8;
	for (int i = 0; i < 80; i++) {
		float h = map(root + sun * away).x;
		open = min(open, 0.5 + 0.5 * h * 11.0 / away);
		if (open <= 0.0 || away > 200.0) break;
		away += clamp(h * 0.7, 0.25, 8.0);
	}
	open = clamp(open, 0.0, 1.0);
	return open * open * (3.0 - 2.0 * open);
}
vec4 look(vec2 s) {
	float pitch = 0.085, far = 900.0, aim = 88.0;
	vec3 ahead = vec3(0, -sin(pitch), cos(pitch)), up = vec3(0, cos(pitch), sin(pitch));
	vec3 o = vec3(0, aim, 0) - ahead * far, d = normalize(ahead * far + vec3(s.x, 0, 0) + up * (s.y - aim * cos(pitch)));
	float go = far - 130.0; vec2 hit = vec2(0); bool found = false;
	for (int i = 0; i < 260; i++) {
		hit = map(o + d * go);
		if (hit.x < 0.02) { found = true; break; }
		go += hit.x * 0.7;
		if (go > far + 130.0) break;
	}
	if (!found) return vec4(0);
	vec3 p = o + d * go, n = normal(p);
	return vec4(colorAt(p, hit.y, d, n, sunAt(p + n * 0.6, SUN), SUN), 1);
}
