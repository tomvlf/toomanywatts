// You from the front, standing on a scale, in the clothes of a sport. OUTFIT comes from the page:
// 0 ride, 1 run, 2 swim, 3 row.
#define RIM
uniform vec3 thumb[2], palm[2];   // the way a thumb stands off the hand, and where the palm looks
uniform float held;               // 1 when the hand on the right holds an oar
const vec3 SUN = normalize(vec3(-0.5, 0.66, -0.62));
const vec2 OAR = vec2(39.0, -17.0);
float box3(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
// An open hand with four fingers and a thumb; around an oar they bend.
float handOf(vec3 p, int i) {
	float k = mix(1.0, 0.9, her), grips = i == 0 ? held : 0.0;
	vec3 q = p - wr[i];
	q = vec3(dot(q, thumb[i]), dot(q, hand[i]), dot(q, palm[i])) / k;
	float d = cap(q, vec3(0, -3, 0), vec3(0, 2, 0), 2.5, 2.6);
	d = smin(d, ell(q - vec3(0, 5.6, 0), vec3(4.3, 5.4, 1.9)), 2.0);
	d = smin(d, ell(q - vec3(2.9, 3.6, 0.9), vec3(2.0, 3.6, 1.7)), 1.2);
	float f = 1e3;
	for (int j = 0; j < 4; j++) {
		float x = 3.1 - 2.05 * float(j), size0 = j == 1 ? 1.0 : j == 3 ? 0.78 : 0.93;
		vec3 a = vec3(x, 9.2 - 0.5 * abs(float(j) - 1.0), 0.0);
		vec3 b = a + mix(vec3(-0.1, 4.6 * size0, 0.9), vec3(0, 2.2, 4.2), grips);
		vec3 c = b + mix(vec3(-0.2, 3.7 * size0, 1.7), vec3(0, -3.6, 2.0), grips);
		f = min(f, min(cap(q, a, b, 1.08, 0.98), cap(q, b, c, 0.98, 0.8)));
	}
	d = smin(d, f, 0.7);
	vec3 a = vec3(3.8, 3.4, 0.9), b = a + mix(vec3(2.0, 3.0, 0.8), vec3(0.6, 2.0, 3.0), grips), c = b + mix(vec3(0.5, 3.1, 0.5), vec3(-1.0, 2.0, 2.4), grips);
	return smin(d, min(cap(q, a, b, 1.45, 1.15), cap(q, b, c, 1.15, 0.9)), 0.8) * k;
}
// A bare foot with five toes.
float foot(vec3 p, int i) {
	vec3 q = inFoot(p, i); q.x *= i == 0 ? 1.0 : -1.0;
	float d = ell(q - vec3(0, -4.2, -2.4), vec3(3.3, 3.6, 4.0));
	d = smin(d, cap(q, vec3(0, -0.5, 0), vec3(0.2, -5.0, 9.0), 3.5, 2.5), 3.0);
	d = smin(d, ell(q - vec3(0.5, -5.9, 9.6), vec3(4.6, 1.9, 6.0)), 2.4);
	float f = 1e3;
	for (int j = 0; j < 5; j++) {
		float u = float(j);
		vec3 a = vec3(-2.9 + 1.75 * u, -6.1, 13.4 - 0.34 * u * u), b = a + vec3(0.05 * u, -0.3, 3.2 - 0.34 * u);
		f = min(f, cap(q, a, b, j == 0 ? 1.45 : 1.0, j == 0 ? 1.35 : 0.85));
	}
	return smax(smin(d, f, 0.5), -q.y - 7.5, 0.5);
}
float glasses(vec3 q) {
	// One bent glass over both eyes, with room for the nose.
	float shell = abs(ell(q - vec3(0, 0.4, -0.3), vec3(8.3, 9.4, 10.5))) - 0.28;
	float low = -2.6 + 1.9 * exp(-q.x * q.x * 0.55) - 0.012 * q.x * q.x;
	float shape = max(max(q.y - 2.5 + 0.018 * q.x * q.x, low - q.y), max(abs(q.x) - 7.3, 1.0 - q.z));
	return smax(shell, shape, 0.35);
}
float straps(vec3 p) {
	vec3 q = inHead(p), m = vec3(abs(q.x), q.yz);
#if OUTFIT == 0
	float d = cap(m, vec3(7.9, 1.5, 3.2), vec3(7.0, -6.2, 2.6), 0.42, 0.42);
	d = min(d, cap(m, vec3(8.1, 1.5, -2.8), vec3(7.0, -6.2, 2.6), 0.42, 0.42));
	d = min(d, cap(m, vec3(7.0, -6.2, 2.6), vec3(3.4, -11.0, 5.0), 0.42, 0.42));
	d = min(d, cap(m, vec3(3.4, -11.0, 5.0), vec3(0, -12.0, 5.6), 0.42, 0.5));
	d = min(d, box3(q - vec3(0, -12.0, 5.8), vec3(1.5, 0.8, 0.7), 0.3));
	return min(d, cap(m, vec3(7.6, 1.0, 3.6), vec3(8.4, 0.6, -3.0), 0.36, 0.36));
#elif OUTFIT == 2
	return min(cap(m, vec3(6.6, 0.3, 5.4), vec3(7.9, 1.2, -1.0), 0.45, 0.45), cap(q, vec3(-1.0, 0.1, 9.0), vec3(1.0, 0.1, 9.0), 0.4, 0.4));
#else
	return cap(m, vec3(7.6, 1.0, 3.6), vec3(8.4, 0.6, -3.0), 0.36, 0.36);
#endif
}
float goggles(vec3 q) { q.x = abs(q.x); return ell(q - vec3(3.7, 0.1, 8.0), vec3(3.3, 2.3, 1.7)); }
float scaleOf(vec3 p) { return box3(p - vec3(0, -6.6, -6.0), vec3(33.0, 6.4, 21.0), 3.4); }
float oar(vec3 p) { return cap(p, vec3(OAR.x, -11, OAR.y), vec3(OAR.x, 172, OAR.y), 1.75, 1.75); }
float blade(vec3 p) {
	vec3 q = p - vec3(OAR.x, 192, OAR.y);
	q.z += 0.004 * q.y * q.y;
	float half0 = mix(2.0, 11.0, smoothstep(-25.0, -6.0, q.y));
	vec3 b = vec3(abs(q.x + 1.5) - half0, abs(q.y) - 24.0, abs(q.z) - 0.5) + 0.8;
	return (length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0) - 0.8) * 0.8;
}
vec2 map(vec3 p) {
	vec2 r = vec2(scaleOf(p), 18.0);
	nearer(r, box3(p - vec3(0, -0.4, -6.0), vec3(28.0, 0.5, 17.0), 0.5), 19.0);
#if OUTFIT == 3
	nearer(r, oar(p), 20.0); nearer(r, blade(p), 21.0);
#endif
	float around = length((p - vec3(0, 92, 0)) / vec3(0.44, 1.12, 0.44)) * 0.44 - 44.0;
	if (around > 8.0) { r.x = min(r.x, around); return r; }
	float t = torso(p), a = 1e5, l = 1e5, legs = 1e5, sleeve = 1e5, both = 1e5;
	vec3 c = into(p, top, chestAxes), b = into(p, hips, pelvisAxes);
	float x = abs(c.x);
	// The collar bones, and on a bare chest the lines of the belly.
	t = smin(t, cap(vec3(x, c.yz), vec3(1.8, -1.6, 4.6), vec3(14.0 * mix(1.0, WIDTH, her), -0.2, 1.8), 1.1, 1.0), 1.6);
#if OUTFIT == 2
	if (her < 0.5 && c.z > 0.0) {
		// The middle line, three lines across and the edges of the belly.
		float rows = 1e3;
		for (int j = 0; j < 3; j++) rows = min(rows, length(vec2(max(x - 4.6, 0.0), c.y + 24.5 + 5.4 * float(j) + 0.12 * x)));
		float mid = length(vec2(x, max(c.y + 12.0, 0.0) + max(-c.y - 43.0, 0.0)));
		float side = length(vec2(x - 7.0 + 0.1 * (c.y + 30.0), max(c.y + 23.0, 0.0) + max(-c.y - 44.0, 0.0)));
		t += 0.42 * exp(-mid * mid * 0.9) + 0.34 * exp(-rows * rows * 1.3) + 0.3 * exp(-side * side * 0.5);
	}
#endif
	for (int i = 0; i < 2; i++) {
		float one = arm(p, i), two = thigh(p, i), low = calf(p, i), h = handOf(p, i);
		// The bones on both sides of the ankle.
		low = smin(low, min(length(p - an[i] - vec3(3.1, 0.3, 0)), length(p - an[i] + vec3(3.1, 0.3, 0))) - 1.3, 1.6);
		both = min(both, two);
		a = min(a, smin(one, h, 1.4)); l = min(l, smin(two, low, 4.0));
		float s = along(p, hp[i], kn[i]);
#if OUTFIT == 0
		sleeve = min(sleeve, smax(one - 0.6, (along(p, sh[i], el[i]) - 0.64) * 29.0, 0.4));
		legs = min(legs, smax(two - 0.45, (s - 0.72) * 44.0, 0.4));
		nearer(r, smax(low - 0.35, (along(p, an[i], kn[i]) - 0.42) * 43.0, 0.4), 10.0);
		nearer(r, shoe(p, i), 11.0); nearer(r, underfoot(p, i, 1.4), 12.0);
		vec3 g = p - wr[i];
		nearer(r, smax(smin(one, h, 1.4) - 0.3, max(dot(g, hand[i]) - 10.5, -dot(g, hand[i]) - 3.5), 0.3), 17.0);
#elif OUTFIT == 2
		if (her < 0.5) legs = min(legs, smax(two - 0.35, (s - 0.66) * 44.0, 0.4));
		l = smin(l, foot(p, i), 1.5);
#else
		#if OUTFIT == 1
		legs = min(legs, leg0(p, i, two));
		#else
		legs = min(legs, smax(two - 0.45, (s - 0.68) * 44.0, 0.4));
		#endif
		nearer(r, smax(low - 0.35, (along(p, an[i], kn[i]) - 0.2) * 43.0, 0.4), 10.0);
		nearer(r, shoe(p, i), 11.0); nearer(r, underfoot(p, i, 2.9), 12.0);
#endif
	}
	float n = neck(p), h = face(p);
	// The two cords of the neck that come together between the collar bones.
	n = smin(n, cap(vec3(x, c.yz), vec3(1.5, -0.6, 4.4), vec3(mix(5.2, 3.6, her), 10.0, 0.5), 1.3, mix(1.5, 1.1, her)), 1.6);
	float body = smin(smin(smin(t, n, 3.0), a, 3.2), l, 3.0);
	nearer(r, smin(body, h, 1.4), h < body ? 3.0 : 2.0);
	// The clothes.
	float waist = b.y - 4.0, seat = smin(t, both, 4.0);
#if OUTFIT == 0
	float shirt = smin(smax(seat - 0.9, -b.y - 4.5, 0.5), sleeve, 3.0);
	shirt = min(shirt, smax(n - 0.9, abs(c.y - 3.2 - 0.12 * c.z) - 2.3, 0.5));
	shirt += 0.1 * sin(c.y * 0.5 + 0.35 * x) * smoothstep(-22.0, -36.0, c.y);
	nearer(r, shirt, 1.0);
	nearer(r, smax(smin(t - 0.4, legs, 3.0), waist, 0.6), 5.0);
	nearer(r, helmet(p), 6.0);
#elif OUTFIT == 1
	// The shorts, and a shirt that always hangs over them.
	float pants = smin(smax(t - 1.1, -b.y - 17.0, 0.6), legs, 2.5);
	float shirt = smax(smax(smin(t - 0.8, pants - 0.7, 2.0), -armHole(c), 0.5), -neckHole(c, 8.0), 0.5);
	shirt += 0.12 * sin(c.y * 0.5 + 0.35 * x) * smoothstep(-18.0, -32.0, c.y);
	nearer(r, smax(shirt, -b.y - 3.5, 0.5), 1.0);
	nearer(r, smax(pants, waist, 0.5), 5.0);
	nearer(r, capOf(p), 6.0);
#elif OUTFIT == 2
	if (her > 0.5) {
		float suit = smax(smax(t - 0.45, -armHole(c) - 1.2, 0.4), -neckHole(c, 12.0), 0.4);
		vec3 h0 = vec3(abs(b.x), b.yz);
		nearer(r, smax(suit, dot(h0.xy - vec2(4.6, -11.0), normalize(vec2(0.72, -0.69))), 0.4), 1.0);
	} else nearer(r, smax(smin(t - 0.35, legs, 3.0), waist + 2.5, 0.5), 5.0);
	vec3 q = inHead(p);
	nearer(r, smax(ell(q - vec3(0, 2.6, -0.7), vec3(8.0, 9.5, 9.8)), -(q.y - 2.2 + 0.24 * (q.z - 4.0) * step(q.z, 4.0) - 0.02 * q.x * q.x), 0.5), 6.0);
	nearer(r, goggles(q), 4.0);
	nearer(r, smax(goggles(q + vec3(0, 0, 0.5)) - 0.75, q.z - 8.6, 0.3), 8.0);
#else
	float suit = smax(smax(t - 0.7, -armHole(c), 0.5), -neckHole(c, 8.0), 0.5);
	suit = smin(suit, legs, 3.0);
	nearer(r, suit, 1.0);
	nearer(r, capOf(p), 6.0);
#endif
#if OUTFIT != 2
	nearer(r, glasses(inHead(p)), 4.0);
	if (her > 0.5) {
		// The hair hangs over one shoulder.
		vec3 q = inHead(p);
		float d = cap(q, vec3(-4.0, -2.0, -8.0), vec3(-9.0, -11.0, -4.0), 2.0, 2.6);
		d = smin(d, cap(q, vec3(-9.0, -11.0, -4.0), vec3(-10.6, -20.0, 5.0), 2.6, 2.8), 3.0);
		d = smin(d, cap(q, vec3(-10.6, -20.0, 5.0), vec3(-9.6, -37.0, 7.5), 2.8, 0.5), 3.0);
		nearer(r, d + 0.08 * sin(q.x * 2.6 + q.y * 0.3), 13.0);
		nearer(r, cap(q, vec3(-7.7, -8.8, -4.9), vec3(-8.5, -10.0, -4.4), 3.0, 3.1), 14.0);
	}
#endif
	nearer(r, straps(p), 7.0);
	// A watch with a bright face.
	vec3 w = mix(el[0], wr[0], 0.9), y = normalize(wr[0] - el[0]);
	nearer(r, max(arm(p, 0) - 0.45, abs(dot(p - w, y)) - 1.25), 15.0);
	vec3 z = normalize(vec3(0.45, 0, -1) - y * dot(vec3(0.45, 0, -1), y)), g = p - w - z * 3.3;
	nearer(r, box3(vec3(dot(g, cross(y, z)), dot(g, y), dot(g, z)), vec3(2.2, 2.5, 0.9), 0.6), 16.0);
	return r;
}
Tones paints(vec3 p, float id) {
	vec3 c = into(p, top, chestAxes), b = into(p, hips, pelvisAxes), q = inHead(p);
	int i = p.x > hips.x ? 0 : 1;
	if (id == 20.0) return pick(p.y < 52.0 && p.y > 36.0, white(), coal());
	if (id == 21.0) return pick(abs(p.y - 190.0) < 5.5, white(), coral());
	if (id == 18.0) {
		if (p.z < -24.0) {
			vec2 e = p.xy - vec2(0, -11.6); float far = length(e), way = atan(e.x, e.y);
			if (far < 8.6 && e.y > 0.0) {
				if (far > 6.2 && far < 7.9 && abs(fract(way * 3.1831 + 0.5) - 0.5) < 0.1) return coal();
				return white();
			}
			if (far < 9.4 && e.y > -0.8) return shorts();
		}
		return coal();
	}
	if (id == 19.0) return pick(abs(fract(p.x * 0.25) - 0.5) < 0.12, coal(), shorts());
	if (id == 15.0 || id == 7.0) return coal();
	if (id == 16.0) {
		vec3 w = mix(el[0], wr[0], 0.9), y = normalize(wr[0] - el[0]);
		return pick(abs(dot(p - w, y)) < 1.7 && abs(p.x - w.x - 1.3) < 1.45, gold(), coal());
	}
	if (id == 14.0) return gold();
	if (id == 13.0) return hair();
	if (id == 17.0) { float s = dot(p - wr[i], hand[i]); return pick(s > 9.6 || s < -2.7, white(), shorts()); }
	if (id == 8.0) return coal();
	if (id == 4.0) {
		// Bright glass, with the sky in it.
#if OUTFIT != 2
		if (q.y > 2.0 - 0.018 * q.x * q.x) return coal();
		if (abs(q.x * 0.5 + q.y + 1.5) < 0.5 || abs(q.x * 0.5 + q.y - 1.2 + 2.0) < 0.2) return Tones(vec3(1.0, 0.86, 0.5), vec3(1.0, 0.86, 0.5), vec3(1.0, 0.9, 0.62), vec3(1));
#endif
		return pick(q.y > -0.6, Tones(vec3(0.75, 0.22, 0.08), vec3(0.88, 0.33, 0.1), vec3(0.97, 0.47, 0.14), vec3(1.0, 0.72, 0.35)), Tones(vec3(0.85, 0.4, 0.1), vec3(0.95, 0.52, 0.14), vec3(1.0, 0.66, 0.2), vec3(1.0, 0.85, 0.5)));
	}
#if OUTFIT == 0
	if (id == 6.0) return helmetInk(p);
	if (id == 11.0 || id == 12.0) {
		vec3 f = inFoot(p, i);
		if (id == 12.0) return coal();
		if (f.z > 3.0 && f.z < 12.5 && abs(fract((f.z - 3.0) * 0.28) - 0.5) < 0.22 && f.y > -5.0) return white();
		return coral();
	}
	if (id == 10.0) {
		float s = along(p, an[i], kn[i]);
		if (s > 0.32 && s < 0.35) return gold();
		if (s > 0.24 && s < 0.3) return kit();
		return white();
	}
	if (id == 5.0) { float s = along(p, hp[i], kn[i]); return pick(s > 0.675, kit(), pick(s > 0.655, white(), shorts())); }
	if (id == 1.0) {
		float x = abs(c.x);
		for (int j = 0; j < 2; j++) {
			float s = along(p, sh[j], el[j]);
			if (s > 0.12 && x > 15.2 * mix(1.0, WIDTH, her) && length(p - mix(sh[j], el[j], s)) < 6.9 + 1.5 * smoothstep(0.4, 0.1, s)) return pick(s > 0.53, white(), pick(s > 0.495, gold(), kit()));
		}
		if (neck(p) < 2.4 && c.y > -1.0) return shorts();
		if (c.z > 0.0 && x < 0.36) return shorts();
		if (c.y < -21.0 && c.y > -27.5) return white();
		if (c.y < -27.5 && c.y > -29.0) return gold();
		if (b.y < -3.7) return white();
		return kit();
	}
#elif OUTFIT == 2
	if (id == 6.0) return pick(abs(q.x) < 1.25, white(), gold());
	if (id == 5.0) {
		if (b.y > -1.6) return kit();
		if (abs(b.x) < 1.9 && b.z > 0.0 && b.y > -7.5 && abs(abs(b.x) - 0.35 - 0.22 * (-1.6 - b.y)) < 0.34) return white();
		vec3 a = hp[i], k = kn[i]; float s = along(p, a, k);
		if (s > 0.625) return kit();
		return pick(abs(b.z + 0.5) < 2.6 && abs(b.x) > 12.0, white(), shorts());
	}
	if (id == 1.0) {
		if (c.y < -21.5 && c.y > -26.0) return white();
		if (c.y < -26.0 && c.y > -27.3) return gold();
		if (neckHole(c, 12.0) < 0.8 || armHole(c) < -0.5) return shorts();
		return kit();
	}
#else
	if (id == 6.0) return pick(length(vec2(q.x, q.y - 7.6)) < 1.7 && q.z > 2.0, coral(), capInk(p));
	if (id == 11.0) {
		vec3 f = inFoot(p, i);
		if (f.z > 2.0 && f.z < 9.0 && abs(f.x) < 2.3 && abs(fract(f.z * 0.55 + abs(f.x) * 0.16) - 0.5) < 0.2) return white();
	}
	if (id == 11.0 || id == 12.0) return trainerInk(p, id);
	if (id == 10.0) { float s = along(p, an[i], kn[i]); return pick(s > 0.14 && s < 0.17, kit(), white()); }
	float s = along(p, hp[i], kn[i]);
	#if OUTFIT == 1
	if (id == 5.0) {
		if (abs(b.x) > 12.0 && abs(b.z + 0.5) < 2.6 && b.y < 3.0) return white();
		return pick(s > mix(0.465, 0.365, her), kit(), shorts());
	}
	#endif
	if (id == 1.0) {
	#if OUTFIT == 3
		if (s > 0.63 && c.y < -40.0) return pick(s > 0.645, kit(), white());
		if (b.y < 4.0) return pick(abs(b.x) > 12.0 && abs(b.z + 0.5) < 2.6, white(), shorts());
		if (b.y < 5.0) return white();
	#endif
		if (armHole(c) < 0.9) return shorts();
		if (neckHole(c, 8.0) < 1.3) return white();
		if (c.y < -21.0 && c.y > -27.5) return white();
		if (c.y < -27.5 && c.y > -29.0) return gold();
		return kit();
	}
#endif
	if (id == 3.0) {
		if (q.z < 1.2 && q.y > -3.0 && length(vec2(q.y + 1.4, q.z + 1.0)) > 2.9 && abs(q.x) > 5.5) return hair();
		// A small smile.
		float line = -6.2 + 0.09 * q.x * q.x;
		if (q.z > 4.0 && abs(q.x) < 2.5 && abs(q.y - line) < 0.2) return Tones(vec3(0.5, 0.2, 0.17), vec3(0.55, 0.24, 0.2), vec3(0.6, 0.27, 0.22), vec3(0.64, 0.3, 0.25));
		if (q.z > 4.0 && abs(q.x) < 2.1 && abs(q.y - line + 0.15) < mix(0.62, 0.9, her) - 0.14 * q.x * q.x) return Tones(vec3(0.66, 0.32, 0.27), vec3(0.76, 0.4, 0.34), mix(vec3(0.88, 0.56, 0.47), vec3(0.86, 0.43, 0.4), her), vec3(0.96, 0.66, 0.58));
		return skin();
	}
#if OUTFIT == 2
	if (id == 2.0 && her < 0.5) {
		if (length(vec2(abs(c.x) - 8.6, c.y + 16.2)) < 1.0 && c.z > 0.0) return Tones(vec3(0.58, 0.3, 0.23), vec3(0.72, 0.42, 0.33), vec3(0.83, 0.55, 0.44), vec3(0.88, 0.62, 0.5));
		if (length(vec2(b.x, (b.y - 7.0) * 0.7)) < 0.6 && b.z > 0.0) return Tones(vec3(0.5, 0.26, 0.2), vec3(0.58, 0.32, 0.25), vec3(0.66, 0.4, 0.31), vec3(0.7, 0.44, 0.35));
	}
#endif
	return skin();
}
float shines(float id) {
	if (id == 4.0) return 0.95;
	if (id == 6.0 || id == 16.0 || id == 18.0 || id == 21.0) return 0.6;
	if (id == 2.0 || id == 3.0) return 0.3;
	return id == 13.0 ? 0.5 : id == 11.0 ? 0.3 : 0.0;
}
vec4 look(vec2 s) { return seen(s, 0.085, 900.0, SUN, 0.0, 88.0); }
