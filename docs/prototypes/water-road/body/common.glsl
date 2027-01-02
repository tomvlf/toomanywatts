#version 300 es
// SPDX-License-Identifier: Apache-2.0
// What the swimmer and the rower share: round shapes that melt together, foam, flat tones of light.
// The page puts this in front of the code of one figure, which gives `map` and `look`.
precision highp float;
// How many samples a pixel has in each direction; the page writes the number here.
#define FINE 3
out vec4 color;
uniform vec2 res;
uniform vec4 view;      // left, top, width, height of the picture in cm
uniform float turn, her, period;
uniform vec4 drop[20];
uniform int dropCount;
// How far away a place is from the figure, and what is there.
vec2 map(vec3 p);
// The color at a place in the picture.
vec4 look(vec2 s);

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
vec3 paint(float d, vec3 deep, vec3 shade, vec3 mid, vec3 light) {
	vec3 c = mix(deep, shade, smoothstep(-0.28, -0.12, d));
	c = mix(c, mid, smoothstep(0.16, 0.3, d));
	return mix(c, light, smoothstep(0.72, 0.84, d));
}
void over(inout vec4 base, vec3 c, float a) { base = vec4(c * a + base.rgb * (1.0 - a), a + base.a * (1.0 - a)); }
void main() {
	vec4 sum = vec4(0);
	for (int i = 0; i < FINE * FINE; i++) {
		vec2 at = (gl_FragCoord.xy + (vec2(i % FINE, i / FINE) + 0.5) / float(FINE) - 0.5) / res;
		sum += look(vec2(view.x + at.x * view.z, -(view.y + (1.0 - at.y) * view.w)));
	}
	color = sum / float(FINE * FINE);
}
