// SPDX-License-Identifier: Apache-2.0
// A sculler in a single boat, seen from behind and above the boat. The rower looks at you, with the
// back to the goal. Everything is one smooth shape in a few flat tones, with a reflection under it.
uniform float flatBlade, wetBlade;
uniform vec3 hips, top, spine;
uniform vec3 sh[2], el[2], wr[2], kn[2], grip[2], end[2], pin[2], ankle[2];
const float PITCH = 0.56;
const float FAR = 1900.0;
const float LONG = 232.0;
const vec3 SUN = normalize(vec3(0.58, 0.74, -0.34));

// The boat: as wide as two hands in the middle, pointed at both ends, with an open place to sit.
float hull(vec3 p) {
	float s = clamp(abs(p.z) / LONG, 0.0, 1.0);
	float w = 17.0 * pow(1.0 - s * s, 0.8) + 0.6;
	float d = length(vec2(p.x, (p.y - 3.0) * 1.35)) - w;
	d = max(d, abs(p.z) - LONG);
	d = smax(d, p.y - 11.0 - 4.0 * s * s, 2.0);
	vec3 q = abs(p - vec3(0, 14, -8)) - vec3(11.0 * (1.0 - 0.00004 * p.z * p.z), 13.0, 88.0);
	float open = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - 1.0;
	return smax(d, -open, 1.2) * 0.9;
}
float bow(vec3 p) { return length(p - vec3(0, 9, LONG + 1.0)) - 4.2; }
float rig(vec3 p) {
	vec3 m = vec3(abs(p.x), p.yz);
	float d = cap(m, vec3(12, 12.5, 16), pin[0] - vec3(0, 4, 0), 2.0, 1.4);
	d = min(d, cap(m, vec3(12, 12.5, -40), pin[0] - vec3(0, 4, 0), 2.0, 1.4));
	return min(d, cap(m, pin[0] - vec3(0, 5, 0), pin[0] + vec3(0, 6, 0), 1.6, 1.3));
}
float seat(vec3 p) { vec3 q = abs(p - vec3(0, hips.y - 10.0, hips.z + 1.0)) - vec3(12.5, 1.0, 10.0); return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - 1.6; }
float board(vec3 p) {
	vec3 q = p - vec3(0, 20, -72); q.yz = rot(0.72) * q.yz;
	q = abs(q) - vec3(11.0, 15.0, 0.6); return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - 0.6;
}
float shoes(vec3 p) {
	vec3 q = vec3(abs(p.x) - 7.0, p.y - 21.0, p.z + 64.5); q.yz = rot(0.72) * q.yz;
	return ell(q - vec3(0, 2, 0), vec3(4.7, 13.5, 4.6));
}
float shaft(vec3 p, int i) { return cap(p, grip[i], end[i], 1.9, 1.6); }
float sleeve(vec3 p, int i) { vec3 a = normalize(end[i] - grip[i]); return cap(p, pin[i] - a * 9.0, pin[i] + a * 11.0, 3.0, 3.0); }
// The place on a blade: along it, across it, and out of its plane.
vec3 onBlade(vec3 p, int i) {
	vec3 a = normalize(end[i] - grip[i]);
	vec3 u = normalize(vec3(0, 1, 0) - a * a.y);
	vec3 f = cross(a, u) * (i == 0 ? 1.0 : -1.0);
	float c = cos(flatBlade * 1.45), s = sin(flatBlade * 1.45);
	vec3 across = u * c + f * s;
	vec3 q = p - end[i];
	return vec3(dot(q, a), dot(q, across), dot(q, cross(a, across)));
}
float blade(vec3 p, int i) {
	vec3 q = onBlade(p, i);
	q.z += 0.0022 * (q.x - 20.0) * (q.x - 20.0) - 0.6;
	// A modern blade: short, wide, and lower on one side.
	float half0 = mix(2.0, 12.0, smoothstep(-6.0, 15.0, q.x));
	vec3 b = vec3(abs(q.x - 19.0) - 24.0, abs(q.y + 2.5 * smoothstep(0.0, 18.0, q.x)) - half0, abs(q.z) - 0.5);
	return (length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0) - 1.0) * 0.8;
}
// The place on the body: to the side, up along the back, and out of the chest.
vec3 inTorso(vec3 p) { vec3 q = p - hips; vec3 f = vec3(0, spine.z, -spine.y); return vec3(q.x, dot(q, spine), dot(q, f)); }
float torso(vec3 p) {
	vec3 q = inTorso(p); vec3 m = vec3(abs(q.x), q.yz);
	float w = mix(1.0, 0.88, her);
	float d = ell(q - vec3(0, 34, 0.5), vec3(16.2 * w, 19.0, 10.4));
	d = smin(d, ell(q - vec3(0, 15, 0.5), vec3(12.8 * w, 15.0, 8.8)), 7.0);
	d = smin(d, ell(q - vec3(0, 1, -1.0), vec3(mix(15.0, 16.0, her), 10.5, 11.0)), 7.0);
	d = smin(d, ell(m - vec3(7.0, mix(39.0, 36.0, her), mix(7.4, 7.8, her)), mix(vec3(7.2, 5.2, 3.8), vec3(5.9, 5.6, 5.2), her)), mix(2.6, 1.8, her));
	d = smin(d, cap(m, vec3(2.5, 53, -1.5), vec3(15.5 * w, 48.5, -0.5), 4.6, 4.6), 5.0);
	// A shallow line down the middle of the front.
	return smax(d, -cap(q, vec3(0, 46, 12.4), vec3(0, 14, 10.9), 1.8, 1.8), 2.6);
}
vec3 headAt() { return top + vec3(0, 21.0, -2.0 - 3.0 * spine.z); }
vec3 inHead(vec3 p) { return (p - headAt()) / 1.16; }
float face(vec3 p) {
	vec3 q = inHead(p); vec3 m = vec3(abs(q.x), q.yz);
	float d = ell(q - vec3(0, 1.8, 0.4), vec3(7.5, 9.2, 9.0));
	d = smin(d, ell(q - vec3(0, -5.4, -2.6), vec3(5.4, 5.2, 5.8)), 4.0);
	d = smin(d, ell(q - vec3(0, -1.9, -9.0), vec3(1.35, 2.5, 1.9)), 1.2);
	d = smin(d, ell(m - vec3(7.5, -0.6, 0.6), vec3(1.2, 2.5, 1.7)), 0.8);
	return d * 1.16;
}
float visor(vec3 p) { vec3 q = inHead(p) - vec3(0, 4.5, -9.6); q.y += 0.02 * q.x * q.x; return ell(q, vec3(6.6, 1.0, 5.4)) * 0.9; }
float shades(vec3 p) { vec3 q = inHead(p); q.x = abs(q.x); return ell(q - vec3(3.3, 0.9, -7.9), vec3(3.3, 2.1, 1.5)) * 1.1; }
float tail(vec3 p) {
	if (her < 0.5) return 1e3;
	vec3 q = inHead(p); float sway = 2.2 * sin(turn * 6.2832);
	return (smin(cap(q, vec3(0, 3, 9), vec3(3.5 + sway, -2, 13), 2.0, 2.9), cap(q, vec3(3.5 + sway, -2, 13), vec3(5.5 + sway * 1.6, -11, 11), 2.9, 0.9), 2.0)) * 1.1;
}
float fist(vec3 p, int i) {
	vec3 a = normalize(end[i] - grip[i]);
	vec3 c = wr[i];
	vec3 q = p - c; float x = dot(q, a); vec3 r = q - a * x;
	float d = length(vec2(max(abs(x) - 3.0, 0.0), length(r))) - 3.9;
	// The four fingers around the grip.
	return d + 0.35 * cos(x * 3.2) * smoothstep(4.5, 3.0, abs(x));
}
float arm(vec3 p, int i) {
	float k = mix(1.0, 0.82, her);
	float d = length(p - mix(sh[i], el[i], 0.1)) - 7.0 * k;
	d = smin(d, limb(p, sh[i], el[i], 5.5 * k, 5.8 * k, 4.0 * k, 0.42), 3.0);
	d = smin(d, limb(p, el[i], wr[i], 3.9 * k, 4.7 * k, 2.6 * k, 0.26), 1.6);
	return smin(d, fist(p, i), 1.4);
}
float leg(vec3 p, int i) {
	float s = i == 0 ? 1.0 : -1.0, k = mix(1.0, 0.92, her);
	vec3 h = vec3(8.5 * s, hips.y, hips.z);
	float d = limb(p, h, kn[i], 9.2 * k, 8.8 * k, 5.9 * k, 0.3);
	d = smin(d, length(p - kn[i]) - 5.9 * k, 2.0);
	vec3 calf = vec3(0, -1.0, 2.5) * 1.0;
	d = smin(d, limb(p, kn[i], ankle[i], 5.2 * k, 5.8 * k, 3.5 * k, 0.32), 2.0);
	return d;
}
// What is hit: 1 the trunk, 2 an arm, 3 the head, 4 the glasses, 5 a leg, 6 the visor, 7 the boat,
// 8 an oar, 9 a blade, 10 metal, 11 a shoe, 12 the seat, 13 hair, 14 the ball on the bow, 15 a sleeve.
void nearer(inout vec2 r, float d, float id) { if (d < r.x) r = vec2(d, id); }
vec2 map(vec3 p) {
	vec2 r = vec2(hull(p), 7.0);
	nearer(r, bow(p), 14.0);
	nearer(r, rig(p), 10.0);
	for (int i = 0; i < 2; i++) { nearer(r, shaft(p, i), 8.0); nearer(r, sleeve(p, i), 15.0); nearer(r, blade(p, i), 9.0); }
	float around = length((p - vec3(0, 50, -5)) / vec3(1.0, 1.0, 1.5)) - 75.0;
	if (around > 8.0) { r.x = min(r.x, around); return r; }
	nearer(r, seat(p), 12.0); nearer(r, board(p), 10.0); nearer(r, shoes(p), 11.0);
	float t = torso(p), a = 1e5, l = 1e5;
	for (int i = 0; i < 2; i++) { a = min(a, arm(p, i)); l = min(l, leg(p, i)); }
	float f = face(p);
	float n = cap(p, top + vec3(0, 1, -1), headAt() + vec3(0, -7, 1), 6.0, 5.2);
	float all = smin(smin(smin(t, n, 3.5), a, 3.0), l, 2.6);
	float id = a < t && a < l ? 2.0 : l < t ? 5.0 : 1.0;
	if (f < all) id = 3.0;
	nearer(r, smin(all, f, 1.0), id);
	nearer(r, visor(p), 6.0); nearer(r, shades(p), 4.0); nearer(r, tail(p), 13.0);
	return r;
}
struct Tones { vec3 deep, shade, mid, light; };
Tones white() { return Tones(vec3(0.55, 0.64, 0.72), vec3(0.74, 0.81, 0.86), vec3(0.93, 0.95, 0.96), vec3(1)); }
Tones red() { return Tones(vec3(0.55, 0.13, 0.1), vec3(0.72, 0.19, 0.14), vec3(0.92, 0.31, 0.22), vec3(1.0, 0.5, 0.4)); }
Tones coal() { return Tones(vec3(0.04, 0.08, 0.1), vec3(0.08, 0.13, 0.16), vec3(0.16, 0.23, 0.27), vec3(0.36, 0.46, 0.52)); }
Tones kit() {
	if (her > 0.5) return Tones(vec3(0.2, 0.13, 0.45), vec3(0.28, 0.2, 0.6), vec3(0.42, 0.34, 0.78), vec3(0.58, 0.51, 0.93));
	return Tones(vec3(0.03, 0.24, 0.28), vec3(0.05, 0.34, 0.37), vec3(0.11, 0.51, 0.53), vec3(0.24, 0.68, 0.67));
}
// The dark room between the decks, where the rower sits.
bool inBoat(vec3 p, float id) { return id == 7.0 && abs(p.x) < 12.4 && abs(p.z + 8.0) < 92.0 && p.y < 10.4; }
// The colours of a place, from dark to light.
Tones paints(vec3 p, float id) {
	Tones skin = Tones(vec3(0.70, 0.43, 0.32), vec3(0.85, 0.58, 0.43), vec3(0.965, 0.77, 0.62), vec3(1.0, 0.89, 0.78));
	if (id == 7.0) {
		// Inside the boat it is dark; a red line runs along the side and over the decks.
		if (inBoat(p, id)) return coal();
		if (p.y > 9.0 && abs(p.x) < 1.5 + 0.004 * (LONG - abs(p.z))) return red();
		if (p.y > 5.2 && p.y < 7.6) return red();
		return white();
	}
	if (id == 8.0 || id == 10.0) return coal();
	if (id == 9.0) {
		float x = onBlade(p, p.x > 0.0 ? 0 : 1).x;
		if (x > 16.0 && x < 27.0) return white();
		if (her > 0.5) return kit();
		return red();
	}
	if (id == 11.0) return red();
	if (id == 12.0 || id == 14.0 || id == 15.0) return white();
	if (id == 4.0) return Tones(vec3(0.05, 0.1, 0.14), vec3(0.08, 0.16, 0.21), vec3(0.13, 0.27, 0.34), vec3(0.5, 0.78, 0.88));
	if (id == 6.0) { if (her > 0.5) return kit(); return red(); }
	Tones hair = Tones(vec3(0.13, 0.1, 0.09), vec3(0.18, 0.14, 0.12), vec3(0.25, 0.2, 0.17), vec3(0.37, 0.3, 0.26));
	if (her > 0.5) hair = Tones(vec3(0.28, 0.13, 0.08), vec3(0.38, 0.19, 0.11), vec3(0.52, 0.28, 0.16), vec3(0.68, 0.41, 0.25));
	if (id == 13.0) return hair;
	if (id == 3.0) {
		vec3 q = inHead(p);
		if (q.y > 4.3 + 0.12 * min(q.z + 2.0, 0.0) - 0.16 * max(q.z, 0.0)) return white();
		if (q.z > 1.6 + 0.3 * abs(q.y) * step(q.y, -2.0) && q.y > -6.5) return hair;
		// A mouth that breathes out on the pull.
		if (q.z < -5.0 && length(vec2(q.x, (q.y + 6.3) * 2.0)) < 1.9) return Tones(vec3(0.5, 0.2, 0.17), vec3(0.58, 0.24, 0.2), vec3(0.68, 0.3, 0.25), vec3(0.75, 0.38, 0.32));
		return skin;
	}
	vec3 q = inTorso(p);
	float x = abs(q.x);
	if (id == 1.0) {
		// One suit for rowing: wide straps, a round neck, a band over the chest.
		float neck = 43.5 + 0.09 * x * x;
		bool strap = x > 6.5 && x < 12.6 && q.y > 36.0;
		bool front = q.y < min(neck, 47.0) && x < 14.6 - 0.16 * max(q.y - 30.0, 0.0);
		if (front || strap) {
			if (q.y > 27.0 && q.y < 32.5) return white();
			return kit();
		}
		return skin;
	}
	if (id == 5.0) {
		float s = p.x > 0.0 ? 1.0 : -1.0;
		vec3 h = vec3(8.5 * s, hips.y, hips.z), k = p.x > 0.0 ? kn[0] : kn[1];
		float way = dot(p - h, k - h) / dot(k - h, k - h);
		vec3 a = p.x > 0.0 ? ankle[0] : ankle[1];
		float low = dot(p - k, a - k) / dot(a - k, a - k);
		if (way < 0.56 && low < 0.1) return kit();
		if (low > 0.72) return white();
		return skin;
	}
	return skin;
}
vec3 colorAt(vec3 p, vec2 hit, vec3 eye, vec3 n, float open) {
	float near = clamp(map(p + n * 4.0).x / 4.0, 0.0, 1.0);
	float d = dot(n, SUN) * 0.95 + 0.1;
	d = mix(min(d, 0.04), d, open) - (1.0 - near) * 0.34;
	Tones c = paints(p, hit.y);
	vec3 k = paint(d, c.deep, c.shade, c.mid, c.light);
	float shine = pow(max(dot(reflect(eye, n), SUN), 0.0), 30.0) * open;
	float gloss = inBoat(p, hit.y) ? 0.0 : hit.y == 7.0 || hit.y == 4.0 || hit.y == 9.0 ? 1.0 : hit.y < 5.5 && hit.y != 1.0 ? 0.6 : 0.0;
	return mix(k, vec3(1), smoothstep(0.45, 0.65, shine) * gloss);
}
vec4 look(vec2 s) {
	vec3 ahead = vec3(0, -sin(PITCH), cos(PITCH)), up = vec3(0, cos(PITCH), sin(PITCH));
	vec3 o = -ahead * FAR;
	vec3 d = normalize(ahead * FAR + vec3(1, 0, 0) * s.x + up * s.y);
	float lift = sea((o + d * (-o.y / d.y)).xz) * 0.8;
	float tw = (lift - o.y) / d.y;
	vec3 w = o + d * tw;
	vec4 base = vec4(0);
	float from = (118.0 - o.y) / d.y;
	float inside = map(w).x;
	// The line of sight: first through the air; what is under the water shifts and fades.
	float t = -1.0, go = from;
	vec2 hit = vec2(0);
	for (int i = 0; i < 190; i++) {
		hit = map(o + d * go);
		if (hit.x < 0.05) { t = go; break; }
		float next = go + hit.x * 0.85;
		go = go < tw && next > tw ? tw + 0.01 : next;
		if (go > tw + 30.0) break;
	}
	bool dry = t > 0.0 && t < tw;
	// The mirror image: the same line bounced off the water, with the waves in it.
	vec3 back = normalize(vec3(d.x + 0.035 * sin(w.z * 0.42 + turn * 12.566) + 0.02 * sin(w.z * 1.1 + w.x * 0.1), -d.y, d.z));
	float seen = -1.0; go = 1.0;
	vec2 twin = vec2(0);
	if (!dry) for (int i = 0; i < 90; i++) {
		twin = map(w + back * go);
		if (twin.x < 0.12) { seen = go; break; }
		go += twin.x * 0.9;
		if (go > 190.0) break;
	}
	vec3 p = o + d * max(t, 0.0);
	vec3 n = vec3(0, 1, 0), wn = n;
	for (int i = 0; i < 2; i++) {
		if (i == 0 ? t < 0.0 : (dry || inside > 30.0)) continue;
		vec3 m = normal(i == 0 ? p : w);
		if (i == 0) n = m; else wn = m;
	}
	vec3 root = dry ? p + n * 0.7 : w + vec3(0, 0.6, 0);
	float open = 1.0, away = 0.6;
	for (int i = 0; i < 70; i++) {
		float h = map(root + SUN * away).x;
		if (h < 0.04) { open = 0.0; break; }
		away += h;
		if (away > 150.0) break;
	}
	vec3 body = t > 0.0 ? colorAt(p, hit, d, n, dry ? open : 1.0) : vec3(0);
	if (!dry) {
		if (seen > 0.0) {
			Tones c = paints(w + back * seen, twin.y);
			over(base, c.mid * 0.86, 0.34 * (1.0 - 0.6 * smoothstep(20.0, 150.0, seen)));
		}
		if (open < 0.5) over(base, vec3(0.02, 0.2, 0.3), 0.17);
		if (t > 0.0) over(base, body * vec3(0.72, 0.88, 0.92), 0.62 * exp(-(t - tw) / 14.0));
		float f = foamy(w.xz);
		float fine = blots(w.xz + 11.0, 27.0);
		float edge = inside / max(length(wn.xz), 0.04) + 9.0 * smoothstep(0.35, 0.8, wn.y);
		// Water against the boat: thin at the front, wider and more broken towards you.
		float aft = smoothstep(170.0, -230.0, w.z);
		float line = 1.0 - smoothstep(0.6 + 3.4 * f * aft, 1.6 + 4.6 * f * aft, edge);
		// Two waves that leave the bow and slide along the boat.
		float wave = abs(w.x) - 15.0 - (LONG - 24.0 - w.z) * 0.16;
		float vee = (1.0 - smoothstep(0.3, 2.6, abs(wave - 5.0 * f))) * smoothstep(LONG - 14.0, LONG - 50.0, w.z) * smoothstep(-60.0, 150.0, w.z) * (0.3 + 0.4 * fine);
		float white = max(line, vee);
		for (int i = 0; i < 2; i++) {
			// The blade pulls a hole in the water with a white edge, and leaves a round eddy behind.
			vec3 q = end[i] + normalize(end[i] - grip[i]) * 20.0;
			float r = length((w.xz - q.xz) / vec2(27.0, 17.0));
			float pull = wetBlade * step(turn, 0.42);
			white = max(white, smoothstep(0.52, 0.62, f * 0.7 + fine * 0.3 + 0.55 - 0.55 * r) * smoothstep(0.02, 0.1, turn) * pull);
			white = max(white, (1.0 - smoothstep(0.03, 0.1, abs(r - 1.15 - 0.3 * f))) * pull * 0.85);
			float dip = fract(turn - 0.96) / 0.12;
			if (dip < 1.0) white = max(white, smoothstep(0.5, 0.58, f * 0.6 + 0.62 - 0.5 * r - 0.35 * dip) * (1.0 - dip));
		}
		white = clamp(white, 0.0, 1.0);
		over(base, mix(vec3(0.8, 0.94, 0.97), vec3(1), smoothstep(0.4, 0.9, white)), white * 0.92);
	} else {
		base = vec4(body, 1);
		float h = (p.y - lift) / max(length(n.xz), 0.25);
		if (hit.y == 7.0 && !inBoat(p, hit.y)) over(base, vec3(1), (1.0 - smoothstep(0.2, 0.8, h - 0.9 * foamy(p.xz * 1.7))) * 0.85);
	}
	if (dropCount > 0) {
		float q = from;
		for (int i = 0; i < 60; i++) {
			float h = splash(o + d * q);
			if (h < 0.05) { if (!dry || q < t) over(base, vec3(1), 0.96); break; }
			q += h; if (q > tw + 1.0) break;
		}
	}
	return base;
}
