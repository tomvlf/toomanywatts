// A cyclist on a racing bike, seen from behind and a little from above, with the hands on the hoods.
uniform vec3 pedal[2];
#ifdef SIDE
uniform float alone;      // 1 for a bike that nobody sits on
const vec3 SUN = normalize(vec3(0.62, 0.7, 0.24));
#else
const vec3 SUN = normalize(vec3(0.6, 0.74, -0.3));
#endif
const vec3 BB = vec3(0, 27, 41);
// The wheels: a tyre and a deep rim, edge-on.
vec2 wheels(vec3 p) {
	p.z = p.z > 49.5 ? p.z - 99.0 : p.z;
	float r = length(vec2(p.y - 34.0, p.z));
	float tyre = length(vec2(r - 32.4, p.x)) - 1.55;
	float rim = max(abs(r - 28.0) - 3.4, abs(p.x) - 1.15);
	float hub = max(r - 2.2, abs(p.x) - 5.0);
#ifdef SIDE
	// Twenty spokes, and the tread of the tyre next to its light side.
	float way = atan(p.y - 34.0, p.z) + turn * 6.2832 * 2.0;
	float gap = 6.2832 / 20.0, a = mod(way, gap) - gap * 0.5;
	float spoke = max(length(vec2(r * sin(a), abs(p.x) - 2.6 * (1.0 - r / 26.0))) - 0.17, r - 26.0);
	rim = max(abs(r - 28.4) - 2.6, abs(p.x) - 1.15);
	rim = min(rim, spoke);
#endif
	return tyre < min(rim, hub) ? vec2(tyre, 20.0) : vec2(min(rim, hub), 21.0);
}
float frameOf(vec3 p) {
	vec3 m = vec3(abs(p.x), p.yz);
	float d = cap(m, vec3(6.4, 34, 0), vec3(1.6, 84, 23.5), 0.95, 0.85);
	d = min(d, cap(m, vec3(6.2, 34, 1), vec3(3.0, 27.5, 38), 1.2, 1.5));
	d = min(d, cap(p, BB, vec3(0, 86, 23), 1.9, 1.7));
	d = min(d, cap(p, BB, vec3(0, 79, 84), 2.6, 2.4));
	d = min(d, cap(p, vec3(0, 84, 24), vec3(0, 90, 81), 1.7, 1.9));
	d = min(d, cap(p, vec3(0, 78, 85), vec3(0, 92, 81), 2.3, 2.3));
	return smin(d, cap(m, vec3(4.6, 70, 88), vec3(5.4, 34, 99), 1.5, 0.9), 1.0);
}
// The black parts: the seat post, the bars with the hoods, the cranks, the gears.
float parts(vec3 p) {
	vec3 m = vec3(abs(p.x), p.yz);
	float d = cap(p, vec3(0, 84, 24), vec3(0, 96, 20), 1.35, 1.35);
	d = min(d, cap(p, vec3(0, 93, 81), vec3(0, 95, 89), 1.7, 1.6));
	d = min(d, cap(m, vec3(0, 95, 89), vec3(20, 95.5, 88), 1.45, 1.5));
	d = min(d, cap(m, vec3(20, 95.5, 88), vec3(20.8, 97, 97), 1.6, 1.9));
	d = min(d, cap(m, vec3(20.8, 97, 97), vec3(21, 104, 103), 2.0, 1.5));
#ifdef SIDE
	// The round drop of the bars.
	float bend = atan(m.y - 89.0, m.z - 93.0), ring0 = length(vec2(length(m.yz - vec2(89.0, 93.0)) - 7.4, m.x - 21.5)) - 1.45;
	if (bend > -1.7 && bend < 1.35) d = min(d, ring0);
	d = min(d, cap(m, vec3(21.5, 81.6, 92.5), vec3(21.5, 82.4, 83.0), 1.45, 1.5));
#else
	d = min(d, cap(m, vec3(21, 96, 98), vec3(21.6, 88, 99), 1.45, 1.4));
	d = min(d, cap(m, vec3(21.6, 88, 99), vec3(22, 83, 91), 1.4, 1.4));
	d = min(d, cap(m, vec3(22, 83, 91), vec3(22, 82.5, 84), 1.45, 1.45));
#endif
	for (int i = 0; i < 2; i++) {
		float s = i == 0 ? 1.0 : -1.0;
		d = min(d, cap(p, vec3(7.0 * s, BB.yz), vec3(8.2 * s, pedal[i].yz), 1.5, 1.1));
		d = min(d, box3(p - pedal[i], vec3(4.0, 0.8, 3.4), 0.5));
	}
	return d;
}
float gears(vec3 p) {
	float ring = max(length(p.yz - BB.yz) - 9.6, abs(p.x - 5.0) - 0.35);
#ifdef SIDE
	// Two rings on four arms; you look through them.
	vec2 g = p.yz - BB.yz; float far = length(g), spin = atan(g.x, g.y) - turn * 6.2832 * -1.0;
	float arms = far * abs(sin(mod(spin, 1.5708) - 0.7854)) - 1.3;
	ring = max(min(abs(far - 8.9) - 0.8, min(abs(far - 6.2) - 0.5, max(arms, far - 9.0))), abs(p.x - 5.0) - 0.35);
#endif
	float small = max(length(p.yz - vec2(34, 0)) - 6.4 + 0.75 * (p.x - 2.0), abs(p.x - 4.0) - 1.9);
	float cage = cap(p, vec3(7.0, 29, 1.5), vec3(6.0, 17.5, 5.0), 1.6, 1.7);
	float chain = min(cap(p, vec3(5, 39.5, 0), vec3(5, 36.5, 40), 0.5, 0.5), cap(p, vec3(6, 16.0, 5.0), vec3(5, 17.6, 40), 0.5, 0.5));
	return min(min(ring, small), min(cage, chain));
}
#ifdef SIDE
float bottleAt(vec3 p) {
	vec3 a = mix(BB, vec3(0, 79, 84), 0.27) + vec3(0, 5.0, -4.0), b = mix(BB, vec3(0, 79, 84), 0.62) + vec3(0, 5.0, -4.0);
	float s = dot(p - a, normalize(b - a)), r = length(p - a - normalize(b - a) * s), long0 = length(b - a);
	float d = max(r - 3.6 + 0.3 * smoothstep(0.5, 0.0, abs(s - long0 * 0.62)), abs(s - long0 * 0.5) - long0 * 0.5);
	return min(d, max(r - 1.6, abs(s - long0 - 1.5) - 1.8)) * 0.8;
}
// The letters TMW in strokes, for the tube that goes down.
float letters(vec2 p) {
	float d = 1e3;
	#define S(ax, ay, bx, by) { vec2 a = vec2(ax, ay), b = vec2(bx, by), q = p - a, e = b - a; d = min(d, length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0))); }
	S(0.0, 2.0, 2.6, 2.0) S(1.3, 2.0, 1.3, 0.0)
	S(4.0, 0.0, 4.2, 2.0) S(4.2, 2.0, 5.4, 0.5) S(5.4, 0.5, 6.6, 2.0) S(6.6, 2.0, 6.8, 0.0)
	S(8.0, 2.0, 8.7, 0.0) S(8.7, 0.0, 9.8, 1.6) S(9.8, 1.6, 10.9, 0.0) S(10.9, 0.0, 11.6, 2.0)
	return d;
}
#endif
float saddle(vec3 p) {
	vec3 q = p - vec3(0, 97.5, 17.0);
	float w = mix(7.6, 2.2, smoothstep(-8.0, 9.0, q.z));
	return smax(ell(q, vec3(w, 2.6, 14.0)), q.z - 13.5, 1.0) * 0.8;
}
// A hand around a hood: the back of the hand with four fingers over it.
float fist(vec3 p, int i) {
	vec3 c = wr[i] + hand[i] * 5.5, q = p - c;
	float d = ell(vec3(q.x, q.y, q.z), vec3(4.0, 3.6, 5.6));
	return smin(d, cap(p, wr[i], c, 2.8, 3.2), 1.5) + 0.25 * cos(q.z * 2.3) * smoothstep(0.0, 2.0, q.z);
}
vec2 map(vec3 p) {
	vec2 r = wheels(p);
	nearer(r, frameOf(p), 22.0); nearer(r, parts(p), 23.0); nearer(r, gears(p), 24.0); nearer(r, saddle(p), 25.0);
	nearer(r, cap(p, vec3(0, 86, 20.4), vec3(0, 90, 19.1), 1.9, 1.9), 26.0);
#ifdef SIDE
	nearer(r, bottleAt(p), 27.0);
	if (alone > 0.5) {
		nearer(r, helmet(p), 6.0);
		return r;
	}
	float around = length((p - vec3(0, 112, 44)) / vec3(0.62, 1.4, 1.05)) * 0.62 - 62.0;
#else
	float around = length((p - vec3(0, 105, 48)) / vec3(0.62, 1.15, 1.0)) * 0.62 - 62.0;
#endif
	if (around > 8.0) { r.x = min(r.x, around); return r; }
	float t = torso(p), a = 1e5, l = 1e5, sleeve = 1e5, legs = 1e5;
	for (int i = 0; i < 2; i++) {
		float one = arm(p, i), two = thigh(p, i), low = calf(p, i);
		a = min(a, smin(one, fist(p, i), 1.2)); l = min(l, smin(two, low, 2.0));
		sleeve = min(sleeve, smax(one - 0.5, (along(p, sh[i], el[i]) - 0.62) * 29.0, 0.4));
		legs = min(legs, smax(two - 0.45, (along(p, hp[i], kn[i]) - 0.74) * 44.0, 0.4));
		nearer(r, min(shoe(p, i), underfoot(p, i, 1.3)), 11.0);
		nearer(r, smax(low - 0.3, (along(p, an[i], kn[i]) - 0.44) * 43.0, 0.4), 10.0);
	}
	float n = neck(p), h = face(p);
	nearer(r, smin(a, l, 0.1), 2.0);
	nearer(r, smin(n, h, 2.0), 3.0);
	float shirt = smin(t - 0.7, sleeve, 3.4);
	shirt = smin(shirt, smax(n - 0.7, dot(p - top, chestAxes[1]) - 3.6, 0.5), 2.0);
	// Small folds under the arms and over the hips.
	vec3 c = into(p, top, chestAxes);
	shirt += 0.1 * sin(c.y * 0.62 + 0.32 * abs(c.x)) * smoothstep(-20.0, -34.0, c.y);
	float low = (dot(p - hips, pelvisAxes[1]) - 2.0);
	nearer(r, smax(shirt, -low - 3.0, 0.5), 1.0);
	nearer(r, smin(smax(t - 0.35, low, 0.6), legs, 3.0), 5.0);
	nearer(r, helmet(p), 6.0);
#ifdef SIDE
	nearer(r, glasses(inHead(p)), 4.0); nearer(r, straps(p), 7.0);
#endif
	if (her > 0.5) {
		vec3 q = inHead(p); float sway = 1.2 * sin(turn * 6.2832);
		nearer(r, smin(cap(q, vec3(0, -3, -8.5), vec3(sway * 0.6, -10, -12), 1.7, 2.7), cap(q, vec3(sway * 0.6, -10, -12), vec3(sway, -21, -13), 2.7, 0.8), 2.0), 13.0);
	}
	return r;
}
Tones paints(vec3 p, float id) {
#ifdef SIDE
	if (id == 20.0) {
		float z = p.z > 49.5 ? p.z - 99.0 : p.z;
		return pick(length(vec2(p.y - 34.0, z)) < 32.0, Tones(vec3(0.5, 0.34, 0.2), vec3(0.62, 0.44, 0.27), vec3(0.78, 0.58, 0.38), vec3(0.88, 0.7, 0.5)), coal());
	}
	if (id == 21.0) {
		float z = p.z > 49.5 ? p.z - 99.0 : p.z, r = length(vec2(p.y - 34.0, z));
		if (r < 25.7) return Tones(vec3(0.5, 0.57, 0.62), vec3(0.62, 0.7, 0.75), vec3(0.8, 0.86, 0.9), vec3(0.97));
	}
	if (id == 22.0) {
		vec3 way = normalize(vec3(0, 79, 84) - BB); float s = dot(p - BB, way), v = dot(p - BB, vec3(0, way.z, -way.y));
		if (abs(v) < 3.0 && s > 20.0 && s < 42.0) { if (letters(vec2((s - 23.5) / 1.45, v / 1.45 + 1.0)) < 0.3) return white(); }
		if (p.z > 88.5 && p.y < 62.0) return white();
	}
	if (id == 24.0 && p.z < 9.0 && p.y > 26.0) return pick(fract(length(p.yz - vec2(34, 0)) * 0.55) < 0.5, coal(), Tones(vec3(0.3, 0.36, 0.4), vec3(0.45, 0.52, 0.57), vec3(0.66, 0.73, 0.77), vec3(0.92, 0.95, 0.97)));
	if (id == 27.0) {
		vec3 a = mix(BB, vec3(0, 79, 84), 0.27) + vec3(0, 5.0, -4.0); float s = dot(p - a, normalize(vec3(0, 79, 84) - BB));
		if (s > 21.0) return coal();
		return pick(s < 6.0 || s > 17.5, white(), gold());
	}
	if (id == 4.0) return glassInk(inHead(p));
	if (id == 7.0) return coal();
#endif
	if (id == 20.0) return coal();
	if (id == 21.0) return Tones(vec3(0.06, 0.09, 0.11), vec3(0.11, 0.16, 0.19), vec3(0.2, 0.27, 0.31), vec3(0.4, 0.49, 0.55));
	if (id == 22.0) return coral();
	if (id == 23.0 || id == 25.0) return coal();
	if (id == 24.0) return Tones(vec3(0.3, 0.36, 0.4), vec3(0.45, 0.52, 0.57), vec3(0.66, 0.73, 0.77), vec3(0.92, 0.95, 0.97));
	if (id == 26.0) return Tones(vec3(0.8, 0.1, 0.08), vec3(0.95, 0.18, 0.14), vec3(1.0, 0.33, 0.26), vec3(1.0, 0.7, 0.62));
	if (id == 11.0) {
		vec3 q = inFoot(p, p.x > 0.0 ? 0 : 1);
		if (q.y < -7.2) return coal();
		if (q.z < -3.5 && abs(q.x) < 1.2) return white();
#ifdef SIDE
		if (q.z > 2.0 && q.z < 12.0 && abs(fract((q.z - 0.35 * q.y) * 0.22) - 0.5) < 0.17 && q.y > -5.4) return white();
#endif
		return coral();
	}
	if (id == 10.0) {
		int i = p.x > 0.0 ? 0 : 1; float s = along(p, an[i], kn[i]);
		if (s > 0.35 && s < 0.385) return gold();
		if (s > 0.27 && s < 0.33) return kit();
		return white();
	}
	if (id == 6.0) return helmetInk(p);
	if (id == 13.0) return hair();
	if (id == 3.0) {
		vec3 q = inHead(p);
		if (q.z < 1.0 && q.y > -4.6 && length(vec2(q.y + 1.4, q.z + 1.0)) > 2.6) return hair();
#ifdef SIDE
		return mouth(q);
#endif
		return skin();
	}
	if (id == 5.0) {
		int i = p.x > 0.0 ? 0 : 1; float s = along(p, hp[i], kn[i]);
		if (s > 0.69) return kit();
		if (s > 0.665) return white();
		return shorts();
	}
	if (id == 1.0) {
		vec3 c = into(p, top, chestAxes);
		for (int i = 0; i < 2; i++) {
			float s = along(p, sh[i], el[i]);
			if (s > 0.18 && length(p - mix(sh[i], el[i], s)) < 7.8 && abs(c.x) > 15.0 * mix(1.0, WIDTH, her)) {
				if (s > 0.5) return white();
				if (s > 0.46) return gold();
				return kit();
			}
		}
		if (c.y < -9.0 && c.y > -15.5) return white();
		if (c.y < -15.5 && c.y > -17.0) return gold();
		if (c.z < 0.0) {
			// Three pockets with a banana, a bar and a phone.
			float x = abs(c.x);
			if (c.y < -32.0 && c.y > -32.9 && x < 11.5) return white();
			if (c.y < -32.9 && (abs(x - 4.0) < 0.28 || abs(x - 11.6) < 0.28)) return shorts();
			vec2 q = vec2(c.x + 7.6, c.y + 30.5);
			if (c.y > -32.0) {
				if (abs(q.x - 0.25 * q.y * q.y * 0.3) < 1.25 && abs(q.y) < 2.8) return gold();
				if (abs(c.x) < 2.3 && c.y < -28.6) return coral();
				if (abs(c.x - 7.6) < 2.1 && c.y < -27.6) return white();
			}
		}
		return kit();
	}
	return skin();
}
float shines(float id) { return id == 6.0 || id == 22.0 || id == 24.0 || id == 26.0 || id == 21.0 || id == 27.0 || id == 4.0 ? 0.9 : id == 2.0 || id == 3.0 ? 0.4 : id == 5.0 || id == 11.0 ? 0.35 : 0.0; }
#ifdef SIDE
vec4 look(vec2 s) { return seen(s, 0.07, 1100.0, SUN, 0.34, 0.0); }
#else
vec4 look(vec2 s) { return seen(s, 0.3, 1100.0, SUN, 0.3, 0.0); }
#endif
