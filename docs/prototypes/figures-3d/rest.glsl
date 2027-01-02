// SPDX-License-Identifier: Apache-2.0
// A hammock with a sleeping cat in it, for the day that you rest.
float lowAt(float z) { return 38.0 + z * z * 0.0062; }
float wideAt(float z) { return 35.0 * sqrt(max(1.0 - z * z / 12100.0, 0.02)); }
float hammock(vec3 p) {
	float w = wideAt(p.z), y = lowAt(p.z) + 0.018 * p.x * p.x + 0.5 * sin(p.z * 0.35 + p.x * 0.2);
	float d = abs((p.y - y) / sqrt(1.0 + 0.0013 * p.x * p.x + 0.00016 * p.z * p.z)) - 0.9;
	return smax(d, max(abs(p.x) - w, abs(p.z) - 104.0), 1.2) * 0.85;
}
float ropes(vec3 p) {
	vec3 m = vec3(abs(p.x), p.y, abs(p.z));
	vec3 ring = vec3(0, lowAt(132.0), 132.0);
	float d = cap(m, ring, vec3(0, 176.0, 168.0), 0.9, 0.9);
	for (int i = 0; i < 4; i++) { float x = float(i) * 3.6; d = min(d, cap(m, vec3(x, lowAt(102.0) + 0.018 * x * x, 102.0), ring, 0.42, 0.42)); }
	return d;
}
// The cat lies curled up with its face to us; its middle is at CAT.
const vec3 CAT = vec3(6.0, 75.5, -4.0);
vec3 inCat(vec3 p) { vec3 q = p - CAT; q.yz = rot(-0.2) * q.yz; return q; }
const vec3 FACE = vec3(9.0, 2.6, 11.5);
float sleeper(vec3 p) {
	vec3 q = inCat(p);
	float d = ell(q - vec3(0, 0.5, -3.0), vec3(11.0, 8.6, 13.5));
	d = smin(d, ell(q - vec3(3.0, 0.4, -9.5), vec3(9.0, 8.8, 7.5)), 3.0);
	vec3 h = q - FACE;
	float head = smin(ell(h, vec3(5.2, 5.2, 6.2)), ell(h - vec3(3.6, -1.9, 0.0), vec3(2.4, 2.0, 3.0)), 1.4);
	for (int i = 0; i < 2; i++) { float s = i == 0 ? 1.0 : -1.0; vec3 e = h - vec3(-0.4, 3.6, 3.5 * s); head = smin(head, cap(e, vec3(0), vec3(-0.3, 4.6, 1.3 * s), 2.1, 0.5), 0.6); }
	d = smin(d, head, 0.8);
	d = smin(d, cap(q, vec3(9.0, -5.0, -10.0), vec3(12.5, -5.4, 0.0), 2.3, 2.3), 0.5);
	return smin(d, cap(q, vec3(12.5, -5.4, 0.0), vec3(13.6, -4.6, 9.0), 2.3, 1.7), 0.5) * 0.9;
}
Tones fur(vec3 p) {
	Tones a = Tones(vec3(0.62, 0.3, 0.1), vec3(0.8, 0.43, 0.15), vec3(0.97, 0.62, 0.26), vec3(1.0, 0.77, 0.44));
	Tones b = Tones(vec3(0.5, 0.22, 0.06), vec3(0.66, 0.31, 0.1), vec3(0.84, 0.46, 0.16), vec3(0.93, 0.58, 0.27));
	vec3 q = inCat(p), h = q - FACE;
	if (length(h) < 9.4 && h.x > -3.0 && h.z > -6.4) {
		if (length(h - vec3(5.8, -1.1, 0.0)) < 0.95) return Tones(vec3(0.6, 0.25, 0.25), vec3(0.7, 0.3, 0.3), vec3(0.88, 0.46, 0.46), vec3(0.95, 0.6, 0.6));
		// Shut eyes: a short line that bends down.
		float z = abs(h.z) - 2.7;
		if (h.x > 2.0 && abs(z) < 1.5 && abs(h.y - 0.3 - 0.3 * z * z) < 0.34) return Tones(vec3(0.3, 0.13, 0.06), vec3(0.34, 0.15, 0.07), vec3(0.4, 0.18, 0.08), vec3(0.45, 0.2, 0.1));
		if (h.x > 2.6 && h.y < -0.8 && abs(h.z) < 3.6) return white();
		return pick(h.y > 2.6 && h.y < 5.2 && abs(abs(h.z) - 0.9) < 0.42, b, a);
	}
	// The stripes go over the back, and the end of the tail is white.
	if (q.x > 11.0 && q.y < -2.4 && q.z > 5.0) return white();
	return pick(abs(fract(q.z * 0.17 + 0.05 * sin(q.y * 0.6)) - 0.5) < 0.13 && q.y > -3.0, b, a);
}
Tones cloth(vec3 p) {
	float x = fract(p.x * 0.09 + 0.5);
	float y = (p.y - lowAt(p.z)) / max(0.018 * wideAt(p.z) * wideAt(p.z), 1.0);
	// The stripes run from one tree to the other; the edge has a hem.
	if (y > 0.9) return white();
	float s = fract(sqrt(max(y, 0.0)) * 4.0 * step(0.0, p.x) + 0.1);
	return pick(s < 0.36, coral(), pick(s < 0.5 || s > 0.86, white(), gold()));
}
