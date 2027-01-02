// SPDX-License-Identifier: Apache-2.0
// The glasses, the straps and the mouth, for everyone whose face you see.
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
Tones glassInk(vec3 q) {
	// Bright glass, with the sky in it.
#if OUTFIT != 2
	if (q.y > 2.0 - 0.018 * q.x * q.x) return coal();
	if (abs(q.x * 0.5 + q.y + 1.5) < 0.5 || abs(q.x * 0.5 + q.y - 1.2 + 2.0) < 0.2) return Tones(vec3(1.0, 0.86, 0.5), vec3(1.0, 0.86, 0.5), vec3(1.0, 0.9, 0.62), vec3(1));
#endif
	return pick(q.y > -0.6, Tones(vec3(0.75, 0.22, 0.08), vec3(0.88, 0.33, 0.1), vec3(0.97, 0.47, 0.14), vec3(1.0, 0.72, 0.35)), Tones(vec3(0.85, 0.4, 0.1), vec3(0.95, 0.52, 0.14), vec3(1.0, 0.66, 0.2), vec3(1.0, 0.85, 0.5)));
}
/** The skin of the face with a small smile on it. */
Tones mouth(vec3 q) {
	float line = -6.2 + 0.09 * q.x * q.x;
	if (q.z > 4.0 && abs(q.x) < 2.5 && abs(q.y - line) < 0.2) return Tones(vec3(0.5, 0.2, 0.17), vec3(0.55, 0.24, 0.2), vec3(0.6, 0.27, 0.22), vec3(0.64, 0.3, 0.25));
	if (q.z > 4.0 && abs(q.x) < 2.1 && abs(q.y - line + 0.15) < mix(0.62, 0.9, her) - 0.14 * q.x * q.x) return Tones(vec3(0.66, 0.32, 0.27), vec3(0.76, 0.4, 0.34), mix(vec3(0.88, 0.56, 0.47), vec3(0.86, 0.43, 0.4), her), vec3(0.96, 0.66, 0.58));
	return skin();
}
