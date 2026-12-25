// SPDX-License-Identifier: Apache-2.0

// First 32 bits of the fractional parts of the cube roots of the first 64 primes (FIPS 180-4).
const K = new Uint32Array(64);
// The same of the square roots of the first eight: the starting state.
const START = new Uint32Array(8);
for (let candidate = 2, found = 0; found < 64; candidate++) {
	let prime = true;
	for (let divisor = 2; divisor * divisor <= candidate; divisor++)
		if (candidate % divisor === 0) prime = false;
	if (!prime) continue;
	if (found < 8) START[found] = (candidate ** (1 / 2) % 1) * 2 ** 32;
	K[found++] = (candidate ** (1 / 3) % 1) * 2 ** 32;
}

/**
 * SHA-256 over bytes that arrive in parts. The browser's own digest needs all of them in one
 * array, which a large backup cannot afford on a phone; use that one for anything small.
 */
export class Sha256 {
	#state = START.slice();
	#words = new Uint32Array(64);
	/** Bytes left over from the last part, always fewer than one 64-byte block. */
	#block = new Uint8Array(64);
	#held = 0;
	#length = 0;

	update(bytes: Uint8Array): this {
		this.#length += bytes.length;
		let at = 0;
		if (this.#held) {
			at = Math.min(64 - this.#held, bytes.length);
			this.#block.set(bytes.subarray(0, at), this.#held);
			this.#held += at;
			if (this.#held < 64) return this;
			this.#compress(this.#block, 0);
			this.#held = 0;
		}
		for (; at + 64 <= bytes.length; at += 64) this.#compress(bytes, at);
		this.#block.set(bytes.subarray(at));
		this.#held = bytes.length - at;
		return this;
	}

	/** The digest as lowercase hex. It ends the hash: nothing can be added afterwards. */
	hex(): string {
		const bits = this.#length * 8;
		const tail = new Uint8Array(this.#held < 56 ? 64 - this.#held : 128 - this.#held);
		tail[0] = 0x80;
		const view = new DataView(tail.buffer);
		view.setUint32(tail.length - 8, Math.floor(bits / 2 ** 32));
		view.setUint32(tail.length - 4, bits >>> 0);
		this.update(tail);
		return Array.from(this.#state, (word) => word.toString(16).padStart(8, '0')).join('');
	}

	#compress(bytes: Uint8Array, at: number) {
		const words = this.#words;
		for (let i = 0; i < 16; i++, at += 4)
			words[i] = (bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3];
		for (let i = 16; i < 64; i++) {
			const x = words[i - 15];
			const y = words[i - 2];
			const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
			const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
			words[i] = words[i - 16] + s0 + words[i - 7] + s1;
		}
		let [a, b, c, d, e, f, g, h] = this.#state;
		for (let i = 0; i < 64; i++) {
			const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
			const t1 = (h + s1 + ((e & f) ^ (~e & g)) + K[i] + words[i]) | 0;
			const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
			const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
			h = g;
			g = f;
			f = e;
			e = (d + t1) | 0;
			d = c;
			c = b;
			b = a;
			a = (t1 + t2) | 0;
		}
		const state = this.#state;
		state[0] += a;
		state[1] += b;
		state[2] += c;
		state[3] += d;
		state[4] += e;
		state[5] += f;
		state[6] += g;
		state[7] += h;
	}
}
