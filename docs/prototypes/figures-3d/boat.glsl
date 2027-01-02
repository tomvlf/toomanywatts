// SPDX-License-Identifier: Apache-2.0
// The single boat with its two oars, for a rower seen from the side. y = 0 is the water.
uniform float flatBlade;
uniform vec3 grip[2], end[2], pin[2];
const float LONG = 232.0;
float hullAt(vec3 p) {
	float s = clamp(abs(p.z) / LONG, 0.0, 1.0);
	float d = length(vec2(p.x, (p.y - 3.0) * 1.35)) - 17.0 * pow(1.0 - s * s, 0.8) - 0.6;
	d = smax(max(d, abs(p.z) - LONG), p.y - 11.0 - 4.0 * s * s, 1.0);
	vec3 q = abs(p - vec3(0, 14, -8)) - vec3(11.0 * (1.0 - 0.00004 * p.z * p.z), 13.0, 88.0);
	return smax(d, 1.0 - length(max(q, 0.0)) - min(max(q.x, max(q.y, q.z)), 0.0), 1.2) * 0.9;
}
// The metal arms beside the boat, the rails and the board for the feet.
float rigAt(vec3 p) {
	vec3 m = vec3(abs(p.x), p.yz);
	float d = cap(m, vec3(12, 12.5, 16), pin[0] - vec3(0, 4, 0), 1.9, 1.3);
	d = min(d, cap(m, vec3(12, 12.5, -40), pin[0] - vec3(0, 4, 0), 1.9, 1.3));
	d = min(d, cap(m, pin[0] - vec3(0, 5, 0), pin[0] + vec3(0, 7, 0), 1.6, 1.3));
	vec3 q = p - vec3(0, 19, -71); q.yz = rot(0.72) * q.yz;
	return min(d, box3(q, vec3(11.0, 14.0, 0.7), 0.5));
}
float seatAt(vec3 p) { return box3(p - vec3(0, hips.y - 11.5, hips.z), vec3(13.0, 1.6, 11.0), 1.4); }
float shaftAt(vec3 p, int i) { return cap(p, grip[i], end[i], 1.7, 1.5); }
float sleeveAt(vec3 p, int i) { vec3 a = normalize(end[i] - grip[i]); return min(cap(p, pin[i] - a * 9.0, pin[i] + a * 11.0, 2.8, 2.8), cap(p, grip[i] - a * 5.0, grip[i] + a * 9.0, 2.0, 2.0)); }
// The place on a blade: along it, across it, and out of its plane.
vec3 onBlade(vec3 p, int i) {
	vec3 a = normalize(end[i] - grip[i]), u = normalize(vec3(0, 1, 0) - a * a.y);
	vec3 f = cross(a, u) * (i == 0 ? 1.0 : -1.0), across = u * cos(flatBlade * 1.45) + f * sin(flatBlade * 1.45), q = p - end[i];
	return vec3(dot(q, a), dot(q, across), dot(q, cross(a, across)));
}
float bladeAt(vec3 p, int i) {
	vec3 q = onBlade(p, i);
	q.z += 0.0022 * (q.x - 20.0) * (q.x - 20.0) - 0.6;
	float wide = mix(2.0, 12.0, smoothstep(-6.0, 15.0, q.x));
	vec3 b = vec3(abs(q.x - 19.0) - 24.0, abs(q.y + 2.5 * smoothstep(0.0, 18.0, q.x)) - wide, abs(q.z) - 0.5);
	return (length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0) - 1.0) * 0.8;
}
// 22 the boat, 23 metal, 24 an oar, 25 a blade, 28 white parts.
void boatParts(inout vec2 r, vec3 p) {
	nearer(r, hullAt(p), 22.0); nearer(r, rigAt(p), 23.0); nearer(r, seatAt(p), 28.0);
	nearer(r, length(p - vec3(0, 9, LONG + 1.0)) - 4.2, 28.0);
	for (int i = 0; i < 2; i++) { nearer(r, shaftAt(p, i), 24.0); nearer(r, sleeveAt(p, i), 29.0); nearer(r, bladeAt(p, i), 25.0); }
}
Tones boatInk(vec3 p, float id) {
	if (id == 22.0) {
		if (abs(p.x) < 12.4 && abs(p.z + 8.0) < 92.0 && p.y < 10.4 && p.y > 0.4 && abs(p.x) < 11.5) return coal();
		if (p.y > 9.3) return coral();
		if (p.y > 5.6 && p.y < 7.4) return coral();
		if (p.y < 2.2) return Tones(vec3(0.5, 0.62, 0.68), vec3(0.66, 0.77, 0.82), vec3(0.82, 0.9, 0.93), vec3(0.95));
		return white();
	}
	if (id == 25.0) {
		float x = onBlade(p, p.x > 0.0 ? 0 : 1).x;
		return pick(x > 16.0 && x < 27.0, white(), coral());
	}
	if (id == 28.0) return white();
	if (id == 29.0) return shorts();
	return coal();
}
