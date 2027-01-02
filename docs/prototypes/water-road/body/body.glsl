#version 300 es
// SPDX-License-Identifier: Apache-2.0
// The swimmer as one smooth body, seen from behind and above, lit by the sun in a few flat tones.
// The output is see-through: skin above the water is solid, below it fades into the water.
precision highp float;
// How many samples a pixel has in each direction; the page writes the number here.
#define FINE 3
out vec4 color;
uniform vec2 res;
uniform vec4 view;      // left, top, width, height of the picture in cm
uniform float turn, roll, headTurn, her, period;
uniform vec3 sh[2], el[2], wr[2], hd[2], hip[2], kn[2], an[2], toe[2];
uniform vec4 drop[20];
uniform int dropCount;
const float PITCH = 0.56;
const float FAR = 620.0;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float cap(vec3 p, vec3 a, vec3 b, float r1, float r2) {
	vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
	return length(pa - ba * h) - mix(r1, r2, h);
}
// A muscle: a limb that is thickest at `m` of the way.
float limb(vec3 p, vec3 a, vec3 b, float r1, float rm, float r2, float m) {
	vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
	float r = h < m ? mix(r1, rm, smoothstep(0.0, 1.0, h / m)) : mix(rm, r2, smoothstep(0.0, 1.0, (h - m) / (1.0 - m)));
	return length(pa - ba * h) - r;
}
vec3 inBody(vec3 p, float share) { p.xy = transpose(rot(roll * share)) * p.xy; return p; }
float torso(vec3 p) {
	float t = clamp(-(p.z + 20.0) / 45.0, 0.0, 1.0);
	vec3 q = inBody(p, mix(1.0, 0.5, t));
	vec3 m = vec3(abs(q.x), q.yz);
	float w = mix(1.0, 0.88, her);
	float d = ell(q - vec3(0, -9.8, -9), vec3(17.0 * w, 9.6, 21));
	d = smin(d, ell(q - vec3(0, -12.0, -38), vec3(12.6 * w, 8.0, 20)), 10.0);
	d = smin(d, ell(q - vec3(0, -14.0, -60), vec3(mix(14.5, 15.5, her), 8.6, 14)), 9.0);
	d = smin(d, ell(m - vec3(6.8, -12.0, -66), vec3(7.6, 7.8, 9.5)), 4.0);
	// The broad back, the shoulder blades and the slope from the neck to the shoulders.
	d = smin(d, ell(m - vec3(11.5 * w, -6.3, -14), vec3(6.6, 6.5, 17)), 6.0);
	d = smin(d, ell(m - vec3(8.6 * w, -1.6, -5), vec3(5.4, 3.2, 8.5)), 3.0);
	d = smin(d, cap(m, vec3(2.5, -2.2, 9), vec3(15.0 * w, -3.6, 1.5), 4.4, 4.6), 5.0);
	d = smax(d, -cap(q, vec3(0, 2.8, 1), vec3(0, -2.6, -54), 2.2, 2.4), 3.4);
	return d;
}
vec3 inHead(vec3 p) { p -= vec3(0.0, -0.6, 25.0); p.xy = transpose(rot(headTurn)) * p.xy; return p / 1.13; }
float head(vec3 p) {
	vec3 q = inHead(p);
	float d = ell(q - vec3(0, 0.6, 1.2), vec3(8.1, 9.3, 10.6));
	d = smin(d, ell(q - vec3(0, -4.6, -5.0), vec3(5.9, 5.4, 6.4)), 4.0);
	d = smin(d, ell(q - vec3(0, -9.6, -1.0), vec3(1.5, 2.0, 2.6)), 1.4);
	return d * 1.13;
}
float goggles(vec3 p) { vec3 q = inHead(p); q.x = abs(q.x); return ell(q - vec3(3.5, -7.9, 2.6), vec3(2.9, 1.9, 2.1)) * 1.13; }
float hand(vec3 p, int i) {
	vec3 d = normalize(hd[i]);
	vec3 t = normalize(vec3(1, 0, 0) - d * d.x);
	vec3 n = cross(d, t);
	vec3 q = p - wr[i];
	vec3 l = vec3(dot(q, t), dot(q, n), dot(q, d));
	if (length(l) > 26.0) return length(l) - 20.0;
	float s = i == 0 ? 1.0 : -1.0;
	float a = ell(l - vec3(0, 0, 5.4), vec3(4.1, 1.9, 5.4));
	for (int f = 0; f < 4; f++) {
		float x = (float(f) - 1.5) * 1.95;
		float tipAt = 16.2 - abs(float(f) - 1.35) * 1.3;
		a = smin(a, cap(l, vec3(x * 0.9, 0, 8.0), vec3(x * 1.12, 0.35, tipAt), 1.15, 0.85), 0.9);
	}
	return smin(a, cap(l, vec3(-s * 2.8, 0, 3.0), vec3(-s * 6.2, 0.5, 8.6), 1.35, 0.95), 1.4);
}
float arm(vec3 p, int i) {
	float k = mix(1.0, 0.82, her);
	vec3 up = sh[i] + (el[i] - sh[i]) * 0.1;
	float d = length(p - up) - 7.0 * k;
	d = smin(d, limb(p, sh[i], el[i], 5.6 * k, 5.7 * k, 3.9 * k, 0.42), 3.0);
	d = smin(d, limb(p, el[i], wr[i], 3.8 * k, 4.5 * k, 2.5 * k, 0.26), 1.6);
	return smin(d, hand(p, i), 1.6);
}
float leg(vec3 p, int i) {
	float d = limb(p, hip[i], kn[i], 8.6, 8.2, 5.3, 0.2);
	d = smin(d, limb(p, kn[i], an[i], 5.0, 5.6, 3.2, 0.3), 2.0);
	return smin(d, cap(p, an[i], toe[i], 3.2, 1.8), 2.0);
}
// What is hit: 1 the trunk, 2 an arm, 3 the head, 4 the goggles, 5 a leg, 6 a drop.
vec2 map(vec3 p) {
	float t = torso(p);
	float a = min(arm(p, 0), arm(p, 1));
	float h = head(p);
	float n = cap(p, vec3(0, -5.5, 7), vec3(0, -5.0, 19), 6.4, 5.5);
	float l = min(leg(p, 0), leg(p, 1));
	float all = smin(smin(t, n, 4.0), a, 4.5);
	all = smin(all, l, 4.0);
	vec2 r = vec2(all, a < t ? 2.0 : 1.0);
	if (l < t && l < a) r.y = 5.0;
	float hh = smin(all, h, 1.2);
	if (h < all) r.y = 3.0;
	r.x = hh;
	float g = goggles(p);
	if (g < r.x) r = vec2(g, 4.0);
	return r;
}
float splash(vec3 p) {
	float d = 1e5;
	for (int i = 0; i < dropCount; i++) d = min(d, length(p - drop[i].xyz) - drop[i].w);
	return d;
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Blots that lie still in the water while the swimmer moves on; they repeat after one stroke.
float blots(vec2 p, float cells) {
	vec2 g = vec2(p.x / (period / cells), (p.y + turn * period) / (period / cells));
	vec2 i = floor(g), f = fract(g); f = f * f * (3.0 - 2.0 * f);
	#define H(o) hash(vec2(i.x + o.x, mod(i.y + o.y, cells)) + cells)
	return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), f.x), f.y);
}
float foamy(vec2 p) { return blots(p, 9.0) * 0.6 + blots(p + 31.0, 19.0) * 0.4; }
float sea(vec2 p) { return 0.5 * sin(p.x * 0.11 + turn * 6.2832) + 0.35 * sin(p.y * 6.2832 * 2.0 / period + turn * 12.566 + p.x * 0.05); }
vec3 normal(vec3 p) {
	// One use of the body in a loop: the graphics chip copies it for every use, which is slow to start.
	vec3 n = vec3(0);
	for (int i = 0; i < 4; i++) {
		vec3 e = 0.5773 * (2.0 * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.0);
		n += e * map(p + 0.12 * e).x;
	}
	return normalize(n);
}
const vec3 SUN = normalize(vec3(0.62, 0.78, 0.12));
vec3 paint(float d, vec3 deep, vec3 shade, vec3 mid, vec3 light) {
	vec3 c = mix(deep, shade, smoothstep(-0.28, -0.12, d));
	c = mix(c, mid, smoothstep(0.16, 0.3, d));
	return mix(c, light, smoothstep(0.72, 0.84, d));
}
vec3 skinAt(vec3 p, vec2 hit, vec3 eye, vec3 n, float open) {
	float near = clamp(map(p + n * 4.0).x / 4.0, 0.0, 1.0);
	float d = dot(n, SUN) * 0.95 + 0.08;
	d = mix(min(d, 0.02), d, open) - (1.0 - near) * 0.38;
	vec3 c = paint(d, vec3(0.70, 0.43, 0.32), vec3(0.85, 0.58, 0.43), vec3(0.965, 0.77, 0.62), vec3(1.0, 0.89, 0.78));
	float wet = pow(max(dot(reflect(eye, n), SUN), 0.0), 26.0) * open;
	if (hit.y == 3.0) {
		vec3 q = inHead(p);
		// The cap comes down to the neck and the forehead.
		float edge = q.z * 0.9 + q.y * 0.62 + 5.6;
		vec3 a = mix(vec3(0.72, 0.36, 0.05), vec3(0.66, 0.16, 0.18), her), b = mix(vec3(0.93, 0.56, 0.1), vec3(0.85, 0.27, 0.27), her);
		vec3 m = mix(vec3(1.0, 0.75, 0.2), vec3(1.0, 0.43, 0.39), her), l = mix(vec3(1.0, 0.87, 0.47), vec3(1.0, 0.62, 0.55), her);
		vec3 k = paint(d, a, b, m, l);
		// The seam over the middle and the strap of the goggles.
		k = mix(k, b * 0.96, (1.0 - smoothstep(0.18, 0.42, abs(q.x))) * 0.75);
		float strap = abs(q.z * 0.97 + q.y * 0.16 - 1.0);
		k = mix(k, paint(d, vec3(0.05, 0.09, 0.12), vec3(0.08, 0.14, 0.18), vec3(0.14, 0.22, 0.27), vec3(0.24, 0.35, 0.42)), 1.0 - smoothstep(0.85, 1.1, strap));
		c = mix(c, k, smoothstep(-0.25, 0.25, edge));
		if (edge > 0.0) wet *= 1.5;
	} else if (hit.y == 4.0) c = paint(d, vec3(0.04, 0.09, 0.13), vec3(0.08, 0.2, 0.28), vec3(0.16, 0.42, 0.54), vec3(0.6, 0.85, 0.92));
	else {
		vec3 q = inBody(p, mix(1.0, 0.5, clamp(-(p.z + 20.0) / 45.0, 0.0, 1.0)));
		vec3 s1 = vec3(0.13, 0.08, 0.33), s2 = vec3(0.2, 0.13, 0.45), s3 = vec3(0.31, 0.22, 0.64), s4 = vec3(0.5, 0.4, 0.86);
		if (her < 0.5) { s1 = vec3(0.03, 0.2, 0.24); s2 = vec3(0.04, 0.28, 0.32); s3 = vec3(0.08, 0.42, 0.45); s4 = vec3(0.2, 0.6, 0.62); }
		float suit = 1e3;
		if (her < 0.5) { if (hit.y != 2.0) suit = max(p.z + 52.0, -(p.z + 86.0)); }
		else if (hit.y != 2.0) {
			float x = abs(q.x);
			suit = max(p.z + 24.0 - 0.055 * x * x, -(p.z + 68.0));
			// Two straps that cross over from the shoulders to the middle of the back.
			float way = clamp((p.z + 26.0) / 32.0, 0.0, 1.0);
			suit = min(suit, max(abs(x - mix(1.0, 10.5, way * way)) - 1.5, -(p.z + 28.0)));
		}
		c = mix(c, paint(d, s1, s2, s3, s4), 1.0 - smoothstep(-0.2, 0.2, suit));
	}
	return mix(c, vec3(1), smoothstep(0.42, 0.62, wet) * 0.85);
}
void over(inout vec4 base, vec3 c, float a) { base = vec4(c * a + base.rgb * (1.0 - a), a + base.a * (1.0 - a)); }
vec4 look(vec2 s) {
	// `s` is a place in the picture in cm, y up.
	vec3 ahead = vec3(0, -sin(PITCH), cos(PITCH)), up = vec3(0, cos(PITCH), sin(PITCH));
	vec3 o = -ahead * FAR;
	vec3 d = normalize(ahead * FAR + vec3(1, 0, 0) * s.x + up * s.y);
	float tw = -o.y / d.y;
	vec3 w = o + d * tw;
	float lift = sea(w.xz);
	tw = (lift - o.y) / d.y; w = o + d * tw;
	vec4 base = vec4(0);
	float from = FAR - 190.0;
	float inside = map(w).x;
	// What lies under the surface shifts a little, as through moving glass.
	vec3 bend = o + vec3(0.9 * sin(w.z * 0.15 + turn * 6.2832) + 0.35 * sin(w.z * 0.33 - turn * 12.566), 0, 0) * smoothstep(0.0, 9.0, inside);
	// One look along the line of sight, first through the air and then through the water.
	float t = -1.0, go = from;
	vec2 hit = vec2(0);
	for (int i = 0; i < 170; i++) {
		hit = map((go < tw ? o : bend) + d * go);
		if (hit.x < 0.03) { t = go; break; }
		float next = go + hit.x * 0.85;
		go = go < tw && next > tw ? tw + 0.01 : next;
		if (go > tw + 70.0) break;
	}
	bool dry = t > 0.0 && t < tw;
	vec3 p = (dry ? o : bend) + d * max(t, 0.0);
	vec3 n = vec3(0, 1, 0), wn = n;
	for (int i = 0; i < 2; i++) {
		if (i == 0 ? t < 0.0 : (dry || inside > 30.0)) continue;
		vec3 m = normal(i == 0 ? p : w);
		if (i == 0) n = m; else wn = m;
	}
	// The shadow: on the skin when it is dry, else on the water.
	vec3 root = dry ? p + n * 0.6 : w + vec3(0, 0.5, 0);
	float open = 1.0;
	float away = 0.5;
	for (int i = 0; i < 60; i++) {
		float h = map(root + SUN * away).x;
		if (h < 0.03) { open = 0.0; break; }
		away += h;
		if (away > 80.0) break;
	}
	vec3 skin = t > 0.0 ? skinAt(p, hit, d, n, dry ? open : 1.0) : vec3(0);
	if (!dry) {
		if (open < 0.5) over(base, vec3(0.02, 0.2, 0.3), 0.2);
		if (t > 0.0) {
			float deep = t - tw;
			vec3 c = mix(skin * vec3(0.78, 0.9, 0.92), vec3(0.1, 0.42, 0.52), smoothstep(0.0, 45.0, deep) * 0.6);
			over(base, c, 0.86 * exp(-deep / 30.0) * (1.0 - 0.95 * smoothstep(-42.0, -128.0, w.z)));
		}
		float f = foamy(w.xz);
		float fine = blots(w.xz + 11.0, 27.0);
		// The white line where skin leaves the water, and a loose second one around it.
		// Measured along the surface: a back just under water lies close below, but makes no edge.
		float edge = inside / max(length(wn.xz), 0.04) + 9.0 * smoothstep(0.35, 0.8, wn.y);
		float line = 1.0 - smoothstep(1.0 + 2.4 * f, 1.8 + 2.6 * f, edge);
		float ring = (1.0 - smoothstep(0.5, 1.1, abs(edge - 7.0 - 5.0 * f))) * step(0.5, fine) * 0.4 * smoothstep(-46.0, -24.0, w.z);
		// The bow wave that the head pushes, like a collar in front of it.
		vec2 b = (w.xz - vec2(0, 24)) / vec2(1.25, 1.0);
		float bow = 1.0 - smoothstep(0.9, 1.9 + f, abs(length(b) - 16.0 - 3.0 * f));
		bow *= smoothstep(-2.0, 10.0, b.y);
		// The kick: white water around the feet, and bubbles that stay behind the arms.
		float feet = exp(-dot((w.xz - vec2(0, -140)) / vec2(21, 27), (w.xz - vec2(0, -140)) / vec2(21, 27)));
		float kick = smoothstep(0.93 - 0.62 * feet, 1.0 - 0.62 * feet, f * 0.75 + fine * 0.25) * smoothstep(0.06, 0.3, feet);
		float trail = exp(-pow(abs(w.x) / 30.0, 2.0)) * smoothstep(-6.0, -40.0, w.z) * smoothstep(-175.0, -60.0, w.z);
		trail = smoothstep(0.7, 0.76, f * 0.6 + fine * 0.4 + 0.12 * (trail - 1.0)) * step(0.1, trail) * 0.8;
		for (int i = 0; i < 2; i++) {
			// Rings that grow where a hand went in.
			float side = i == 0 ? 1.0 : -1.0;
			float age = fract(turn + (i == 0 ? 0.0 : 0.5) - 0.97);
			if (age < 0.3) {
				float a = age / 0.3;
				float r = length((w.xz - vec2(side * 17.0, 74.0 - age * period * 0.9)));
				trail = max(trail, (1.0 - smoothstep(0.6, 1.5, abs(r - 4.0 - 15.0 * a))) * (1.0 - a));
				trail = max(trail, smoothstep(0.3, 0.42, f - r / 34.0 + 0.2 - a * 0.7) * (1.0 - a));
			}
		}
		float white = clamp(max(max(line, ring), max(max(bow * 0.95, kick), trail)), 0.0, 1.0);
		// A light blue edge under the white gives the foam some body.
		over(base, mix(vec3(0.8, 0.94, 0.97), vec3(1), smoothstep(0.4, 0.9, white)), white * 0.94);
	} else {
		base = vec4(skin, 1);
		// Water still runs off just above the surface.
		float h = (p.y - lift) / max(length(n.xz), 0.25);
		over(base, vec3(1), (1.0 - smoothstep(0.3, 0.9, h - 0.9 * foamy(p.xz * 1.7))) * 0.85);
	}
	if (dropCount > 0) {
		float q = from;
		for (int i = 0; i < 60; i++) {
			float h = splash(o + d * q);
			if (h < 0.04) { if (!dry || q < t) over(base, vec3(1), 0.96); break; }
			q += h; if (q > tw + 1.0) break;
		}
	}
	// The picture ends softly behind the feet.
	return base * smoothstep(-view.y - view.w + 2.0, -view.y - view.w + 26.0, s.y);
}
void main() {
	vec4 sum = vec4(0);
	for (int i = 0; i < FINE * FINE; i++) {
		vec2 at = (gl_FragCoord.xy + (vec2(i % FINE, i / FINE) + 0.5) / float(FINE) - 0.5) / res;
		sum += look(vec2(view.x + at.x * view.z, -(view.y + (1.0 - at.y) * view.w)));
	}
	color = sum / float(FINE * FINE);
}
