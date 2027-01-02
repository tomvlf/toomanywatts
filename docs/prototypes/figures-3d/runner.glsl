// A runner, seen from behind and a little from above, in a singlet, loose shorts and a cap.
#ifdef SIDE
const vec3 SUN = normalize(vec3(0.62, 0.7, 0.24));
#else
const vec3 SUN = normalize(vec3(0.6, 0.74, -0.3));
#endif
// A hand that is half closed, with the thumb on top.
float fist(vec3 p, int i) {
	vec3 c = wr[i] + hand[i] * 5.0, q = p - c;
	vec3 up = normalize(el[i] - sh[i]);
	float d = length(q * vec3(1.0, 1.0, 1.0)) - 4.1;
	d = smin(d, cap(p, wr[i], c, 2.7, 3.0), 1.6);
	return smin(d, cap(p, c - up * 3.2, c - up * 2.0 + hand[i] * 3.6, 1.4, 1.2), 0.8);
}
vec2 map(vec3 p) {
	vec2 r = vec2(1e5, 0);
	float around = length((p - vec3(0, 92, 0)) / vec3(0.6, 1.15, 1.0)) * 0.6 - 62.0;
	if (around > 8.0) return vec2(around, 0);
	float t = torso(p), a = 1e5, l = 1e5, cloth = 1e5;
	for (int i = 0; i < 2; i++) {
		float one = arm(p, i), two = thigh(p, i), low = calf(p, i);
		a = min(a, smin(one, fist(p, i), 1.2)); l = min(l, smin(two, low, 2.0));
		cloth = min(cloth, leg0(p, i, two));
		nearer(r, shoe(p, i), 11.0); nearer(r, underfoot(p, i, 2.9), 12.0);
		nearer(r, smax(low - 0.3, (along(p, an[i], kn[i]) - 0.2) * 43.0, 0.4), 10.0);
	}
	float n = neck(p), h = face(p), whole = smin(t, n, 3.0);
	nearer(r, smin(smin(whole, a, 3.2), l, 3.0), 2.0);
	nearer(r, h, 3.0);
	vec3 c = into(p, top, chestAxes), b = into(p, hips, pelvisAxes);
	// The singlet: wide arm holes and a round neck.
	float x = abs(c.x);
	float shirt = t - 0.8 + 0.12 * sin(c.y * 0.55 + 0.4 * x) * smoothstep(-18.0, -32.0, c.y);
	shirt = smax(smax(shirt, -armHole(c), 0.5), -neckHole(c, 7.0), 0.5);
	nearer(r, smax(shirt, -b.y - 1.5, 0.5), 1.0);
	nearer(r, smin(smax(t - 1.1, max(b.y - 5.0, -b.y - 17.0), 0.6), cloth, 2.5), 5.0);
	nearer(r, capOf(p), 6.0);
#ifdef SIDE
	nearer(r, glasses(inHead(p)), 4.0); nearer(r, straps(p), 7.0);
#endif
	if (her > 0.5) {
		vec3 q = inHead(p); float sway = 5.0 * sin(turn * 6.2832 - 0.7), lift = 2.0 * cos(turn * 12.566);
		vec3 m = vec3(sway * 0.45, -2.5 + lift * 0.5, -14.5);
		nearer(r, smin(cap(q, vec3(0, 3.0, -9.0), m, 1.8, 3.0), cap(q, m, vec3(sway * 1.3, -14.0 + lift, -14.5), 3.0, 0.7), 2.0), 13.0);
		nearer(r, length(q - vec3(0, 3.0, -9.6)) - 2.1, 14.0);
	}
	return r;
}
Tones paints(vec3 p, float id) {
#ifdef SIDE
	if (id == 4.0) return glassInk(inHead(p));
	if (id == 7.0) return coal();
#endif
	if (id == 14.0) return gold();
	if (id == 13.0) return hair();
	if (id == 12.0 || id == 11.0) return trainerInk(p, id);
	if (id == 10.0) {
		int i = length(p - an[0]) < length(p - an[1]) ? 0 : 1; float s = along(p, an[i], kn[i]);
		if (s > 0.145 && s < 0.175) return kit();
		return white();
	}
	if (id == 6.0) return capInk(p);
	if (id == 3.0) {
		vec3 q = inHead(p);
		if (q.z < 1.0 && q.y > -4.8 && length(vec2(q.y + 1.4, q.z + 1.0)) > 2.6) return hair();
#ifdef SIDE
		return mouth(q);
#endif
		return skin();
	}
	if (id == 5.0) {
		int i = p.x > hips.x ? 0 : 1;
		vec3 b = into(p, hips, pelvisAxes);
		if (abs(b.x) > 12.4 && abs(b.z + 0.5) < 2.2) return white();
		if (along(p, hp[i], kn[i]) > mix(0.465, 0.365, her)) return kit();
		return shorts();
	}
	if (id == 1.0) {
		vec3 c = into(p, top, chestAxes);
		if (armHole(c) < 0.9 || neckHole(c, 7.0) < 0.9) return shorts();
		if (c.y < -20.0 && c.y > -26.5) return white();
		if (c.y < -26.5 && c.y > -28.0) return gold();
		return kit();
	}
	// The watch on the left; from the side it is on the arm that you see.
#ifdef SIDE
	#define WATCH 0
#else
	#define WATCH 1
#endif
	float s = along(p, el[WATCH], wr[WATCH]);
	if (length(p - mix(el[WATCH], wr[WATCH], s)) < 5.0 && s > 0.84 && s < 0.98) return coal();
	return skin();
}
float shines(float id) { return id == 2.0 || id == 3.0 ? 0.4 : id == 13.0 || id == 4.0 ? 0.5 : id == 11.0 ? 0.3 : 0.0; }
#ifdef SIDE
vec4 look(vec2 s) { return seen(s, 0.07, 1100.0, SUN, 0.34, 0.0); }
#else
vec4 look(vec2 s) { return seen(s, 0.3, 1100.0, SUN, 0.3, 0.0); }
#endif
