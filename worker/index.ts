// SPDX-License-Identifier: Apache-2.0
/**
 * @file Optional same-origin OAuth routes for Intervals.icu (phase 3, decision D5 = option C;
 * public client + PKCE, owner decision D1). This module is the Cloudflare Worker entry, imported
 * by cloudflare.config.ts with the `cf-worker` attribute — it is never bundled into the SPA.
 *
 * It answers only GET /api/intervals-oauth/config and POST /api/intervals-oauth/exchange and
 * passes every other request through to the static assets. Stateless: no storage bindings, no
 * console logging of bodies, no secrets (the public client needs none). A deployment without
 * INTERVALS_CLIENT_ID answers 404, so the app hides the OAuth button and keeps BYOK.
 */

const CONFIG_PATH = '/api/intervals-oauth/config';
const EXCHANGE_PATH = '/api/intervals-oauth/exchange';
const TOKEN_URL = 'https://intervals.icu/api/oauth/token';
/** The exchange request body is capped; authorization codes live ~2 minutes and are single-use. */
const MAX_BODY_BYTES = 4096;
const UPSTREAM_TIMEOUT_MS = 15_000;
/** intervals.icu sits behind Cloudflare, which challenges non-browser clients (README §2c). */
const USER_AGENT =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface Env {
	ASSETS: { fetch(request: Request): Promise<Response> };
	INTERVALS_CLIENT_ID?: string;
}

/** JSON answer; every route answer is no-store so tokens and codes never enter a cache. */
const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
	});

/** Empty answer with the same no-store guarantee. */
const empty = (status: number): Response =>
	new Response(null, { status, headers: { 'cache-control': 'no-store' } });

/**
 * Generic athlete-facing errors. Upstream error bodies are never forwarded verbatim: the
 * phase-0 probe showed they leak Java/Spring internals (class names, NumberFormatException).
 */
function upstreamError(status: number): Response {
	if (status === 400 || status === 401 || status === 403) {
		return json({ error: 'The code was refused; start the connection again.' }, 400);
	}
	if (status === 429) {
		return json({ error: 'Intervals.icu is limiting requests. Try again in a few minutes.' }, 429);
	}
	return json({ error: 'Intervals.icu could not complete the sign-in. Try again.' }, 502);
}

/** The text of a request body, or null once it is larger than allowed; the rest is never read. */
async function readCapped(request: Request): Promise<string | null> {
	if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return null;
	const reader = request.body?.getReader();
	if (!reader) return '';
	const decoder = new TextDecoder();
	let text = '';
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return text + decoder.decode();
		size += value.byteLength;
		if (size > MAX_BODY_BYTES) {
			await reader.cancel();
			return null;
		}
		text += decoder.decode(value, { stream: true });
	}
}

/** Whether an address lies on this very site. */
const isOwn = (address: unknown, origin: string): boolean =>
	typeof address === 'string' && URL.canParse(address) && new URL(address).origin === origin;

/** Forwards the authorization code + PKCE verifier server-to-server; no secret exists (D1). */
async function exchange(request: Request, env: Env): Promise<Response> {
	const clientId = env.INTERVALS_CLIENT_ID;
	if (!clientId) return empty(404);
	const { origin } = new URL(request.url);
	// Browsers name the asking site on every POST; only the app itself may use this route.
	if (request.headers.get('origin') !== origin) return empty(403);
	let body: Record<string, unknown> | null;
	try {
		const text = await readCapped(request);
		if (text === null) return json({ error: 'The sign-in request is too large.' }, 413);
		body = JSON.parse(text) as Record<string, unknown> | null;
	} catch {
		body = null;
	}
	if (!body || typeof body !== 'object' || !isOwn(body.redirect_uri, origin))
		return json({ error: 'The sign-in request could not be read.' }, 400);
	// The client_id always comes from the environment, never from the request body.
	const upstream = await fetch(TOKEN_URL, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'application/json',
			'user-agent': USER_AGENT
		},
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code: String(body.code ?? ''),
			code_verifier: String(body.code_verifier ?? ''),
			redirect_uri: String(body.redirect_uri ?? ''),
			client_id: clientId
		}),
		signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
	}).catch(() => null);
	if (!upstream) return json({ error: 'Intervals.icu could not be reached. Try again.' }, 502);
	if (!upstream.ok) return upstreamError(upstream.status);
	// Success bodies (the token JSON) pass through; anything unreadable is reported, not faked.
	const token: unknown = await upstream.json().catch(() => null);
	if (!token || typeof token !== 'object') {
		return json({ error: 'Intervals.icu sent an unreadable reply.' }, 502);
	}
	return json(token);
}

/**
 * The Worker entry. No per-IP rate limit is implemented in code: the stateless free-tier
 * handler has no bindings for it (documented choice, phase 3). Authorization codes are
 * single-use and live ~2 minutes, so the abuse value is minimal; a dashboard rate rule can be
 * added later without touching this file.
 */
export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const { pathname } = new URL(request.url);
		if (pathname === CONFIG_PATH) {
			if (request.method !== 'GET') return empty(405);
			// Without the env var the route is absent: the app hides the OAuth button (404).
			return env.INTERVALS_CLIENT_ID ? json({ clientId: env.INTERVALS_CLIENT_ID }) : empty(404);
		}
		if (pathname === EXCHANGE_PATH) {
			if (request.method !== 'POST') return empty(405);
			return exchange(request, env);
		}
		if (pathname.startsWith('/api/intervals-oauth/')) return empty(404);
		// Everything else is the static app.
		const asset = await env.ASSETS.fetch(request);
		// For a file that is gone the assets answer with the start page, and the header rule for
		// this folder lets browsers keep that for a year. Say that it is gone instead.
		if (
			pathname.startsWith('/_app/') &&
			asset.headers.get('content-type')?.startsWith('text/html')
		) {
			await asset.body?.cancel();
			return empty(404);
		}
		return asset;
	}
};
