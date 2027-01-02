// SPDX-License-Identifier: Apache-2.0
// The cat that sits beside the scale and looks up at you, with a tail that sways.
#define RIM
uniform vec3 tail[6];
uniform float blink, breath;
const vec3 SUN = normalize(vec3(-0.5, 0.66, -0.62));
const vec3 HEAD = vec3(0, 27.0, -4.0);
struct Tones { vec3 deep, shade, mid, light; };
// The cat looks at us and a little to the right, up to the person on the scale.
vec3 own(vec3 p) { p.xz = rot(-0.62) * p.xz; return p; }
vec3 inFace(vec3 q) { q -= HEAD; q.xz = rot(-0.2) * q.xz; q.yz = rot(-0.24) * q.yz; return q; }
float ears(vec3 f) {
	vec3 m = vec3(abs(f.x), f.yz);
	vec3 e = m - vec3(4.3, 5.0, 0.4); e.xy = rot(0.32) * e.xy;
	float d = max(length(vec2(e.x, e.z * 1.7)) - 3.0 + 0.47 * (e.y + 0.6), -e.y - 2.5);
	return smax(d * 0.8, -ell(e - vec3(0, 0.6, -2.0), vec3(1.7, 3.6, 1.5)), 0.4);
}
float coat(vec3 q) {
	vec3 m = vec3(abs(q.x), q.yz);
	float d = ell(q - vec3(0, 10.0, 4.2), vec3(7.2 + breath, 10.6, 8.0));
	d = smin(d, ell(q - vec3(0, 16.0, -1.6), vec3(5.4 + breath, 8.6, 5.3)), 5.0);
	d = smin(d, ell(m - vec3(5.8, 5.8, 2.2), vec3(3.6, 6.0, 6.4)), 1.8);
	d = smin(d, ell(m - vec3(6.2, 1.5, -5.2), vec3(2.2, 1.6, 3.8)), 1.2);
	d = smin(d, cap(m, vec3(2.9, 13.5, -4.6), vec3(2.5, 2.4, -7.2), 2.4, 1.7), 1.6);
	d = smin(d, ell(m - vec3(2.5, 1.4, -8.2), vec3(2.1, 1.5, 2.8)), 0.9);
	vec3 f = inFace(q), g = vec3(abs(f.x), f.yz);
	float h = ell(f, vec3(6.5, 5.6, 5.7));
	h = smin(h, ell(g - vec3(2.6, -1.9, -3.4), vec3(3.3, 2.5, 2.7)), 1.5);
	h = smin(h, ell(g - vec3(0.95, -1.9, -5.4), vec3(1.5, 1.25, 1.3)), 0.5);
	h = smin(h, ears(f), 1.2);
	return smin(d, h, 3.0);
}
void nearer(inout vec2 r, float d, float id) { if (d < r.x) r = vec2(d, id); }
vec2 map(vec3 p) {
	vec3 q = own(p);
	vec2 r = vec2(coat(q), 1.0);
	float t = 1e3;
	for (int i = 0; i < 5; i++) t = smin(t, cap(q, tail[i], tail[i + 1], 2.15 - 0.16 * float(i), 2.05 - 0.16 * float(i)), 1.0);
	nearer(r, smin(t, r.x, 0.6), t < r.x ? 2.0 : 1.0);
	vec3 f = inFace(q), g = vec3(abs(f.x), f.yz);
	nearer(r, ell(g - vec3(2.65, 0.5, -4.55), vec3(1.55, 1.6, 1.1)), 3.0);
	nearer(r, ell(f - vec3(0, -0.85, -6.5), vec3(0.85, 0.6, 0.55)), 4.0);
	return r;
}
Tones fur(float k) {
	Tones a = Tones(vec3(0.66, 0.33, 0.08), vec3(0.83, 0.47, 0.13), vec3(0.96, 0.64, 0.25), vec3(1.0, 0.77, 0.42));
	Tones b = Tones(vec3(0.48, 0.2, 0.05), vec3(0.62, 0.3, 0.07), vec3(0.79, 0.43, 0.11), vec3(0.88, 0.54, 0.2));
	return Tones(mix(a.deep, b.deep, k), mix(a.shade, b.shade, k), mix(a.mid, b.mid, k), mix(a.light, b.light, k));
}
Tones cream() { return Tones(vec3(0.72, 0.58, 0.45), vec3(0.88, 0.77, 0.64), vec3(0.99, 0.93, 0.84), vec3(1.0, 0.98, 0.94)); }
Tones paints(vec3 p, float id) {
	vec3 q = own(p), f = inFace(q);
	if (id == 3.0) {
		if (blink > 0.5) return fur(1.0);
		vec2 e = vec2(abs(f.x) - 2.5, f.y - 0.55);
		if (length(e - vec2(-0.1, 0.5) * vec2(sign(f.x), 1.0) - vec2(0.35 * sign(f.x), 0)) < 0.34) return Tones(vec3(1), vec3(1), vec3(1), vec3(1));
		if (length(e * vec2(1.25, 0.95)) < 0.95) return Tones(vec3(0.07, 0.05, 0.05), vec3(0.08, 0.06, 0.06), vec3(0.1, 0.08, 0.08), vec3(0.14, 0.12, 0.12));
		return Tones(vec3(0.35, 0.48, 0.12), vec3(0.48, 0.62, 0.18), vec3(0.64, 0.78, 0.28), vec3(0.78, 0.9, 0.45));
	}
	if (id == 4.0) return Tones(vec3(0.7, 0.28, 0.26), vec3(0.8, 0.36, 0.33), vec3(0.92, 0.48, 0.44), vec3(1.0, 0.64, 0.6));
	if (id == 2.0) {
		float best = 1e3, along0 = 0.0;
		for (int i = 0; i < 5; i++) {
			vec3 pa = q - tail[i], ba = tail[i + 1] - tail[i]; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
			float d = length(pa - ba * h); if (d < best) { best = d; along0 = float(i) + h; }
		}
		if (along0 > 4.45) return cream();
		return fur(smoothstep(0.1, 0.16, fract(along0 * 1.15 + 0.1) - 0.5));
	}
	// The face: white around the mouth, three lines on the forehead and two on each cheek.
	if (length(f) < 9.0 && q.y > 20.0) {
		vec3 e = vec3(abs(f.x), f.yz) - vec3(4.3, 5.0, 0.4); e.xy = rot(0.32) * e.xy;
		if (e.y > -0.6 && f.y > 4.0) {
			if (ell(e - vec3(0, 0.6, -2.0), vec3(1.75, 3.7, 1.6)) < 0.12 && f.z < 0.6) return Tones(vec3(0.72, 0.38, 0.34), vec3(0.82, 0.48, 0.43), vec3(0.95, 0.66, 0.6), vec3(1.0, 0.78, 0.72));
			return fur(0.0);
		}
		float mouth = length(vec2(abs(f.x) - 0.75, f.y + 2.1)) ;
		if (f.z < -4.0 && abs(mouth - 0.75) < 0.13 && f.y < -2.35) return Tones(vec3(0.4, 0.2, 0.12), vec3(0.45, 0.24, 0.14), vec3(0.5, 0.27, 0.16), vec3(0.55, 0.3, 0.18));
		if (f.z < -2.5 && length(vec2(f.x * 0.72, f.y + 2.9)) < 2.5) return cream();
		if (f.y > 2.2 && (abs(f.x) < 0.5 || abs(abs(f.x) - 1.75 - 0.12 * f.y) < 0.42)) return fur(1.0);
		if (abs(f.x) > 4.0 && f.z < 2.0 && (abs(f.y + 0.3 - 0.28 * abs(f.x) + 1.2) < 0.36 || abs(f.y + 2.2 - 0.28 * abs(f.x) + 1.2) < 0.36)) return fur(1.0);
		return fur(0.0);
	}
	if (q.y < 2.9 && q.z < -4.0) return cream();
	if (q.z < -2.6 && length(vec2(q.x / (3.5 + 0.35 * sin(q.y * 2.1)), (q.y - 16.6) / 6.6)) < 1.0) return cream();
	// Stripes that run down from the back.
	float s = abs(q.x) * 0.55 + q.y * 0.16 + 0.5 * sin(q.y * 0.42);
	float stripe = sin(q.z * 0.95 + q.y * 0.52 + s);
	return fur(smoothstep(0.5, 0.58, stripe) * step(-3.0 - 0.3 * abs(q.x), q.z));
}
vec4 look(vec2 s) {
	vec3 ahead = vec3(0, -sin(0.085), cos(0.085)), up = vec3(0, cos(0.085), sin(0.085));
	vec3 o = vec3(0, 18, 0) - ahead * 400.0, d = normalize(ahead * 400.0 + vec3(1, 0, 0) * s.x + up * (s.y - 18.0));
	float go = 340.0, t = -1.0; vec2 hit = vec2(0);
	for (int i = 0; i < 150; i++) {
		hit = map(o + d * go);
		if (hit.x < 0.01) { t = go; break; }
		go += hit.x * 0.75;
		if (go > 460.0) break;
	}
	if (t < 0.0) return vec4(0);
	vec3 p = o + d * t, n = normal(p);
	float open = 1.0, away = 0.4;
	for (int i = 0; i < 50; i++) { float h = map(p + n * 0.25 + SUN * away).x; if (h < 0.02) { open = 0.0; break; } away += h * 0.9; if (away > 50.0) break; }
	float near = clamp(map(p + n * 1.6).x / 1.6, 0.0, 1.0);
	float l = dot(n, SUN) * 0.95 + 0.14;
	l = mix(min(l, 0.04), l, open) - (1.0 - near) * 0.3;
	Tones c = paints(p, hit.y);
	vec3 k = hit.y == 3.0 ? c.mid : paint(l, c.deep, c.shade, c.mid, c.light);
	float edge = pow(1.0 - max(dot(n, -d), 0.0), 3.0) * smoothstep(0.1, 0.6, n.x);
	return vec4(mix(k, c.light, smoothstep(0.3, 0.42, edge) * 0.8), 1);
}
