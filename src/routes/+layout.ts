// SPDX-License-Identifier: Apache-2.0
// Training routes use browser-only APIs and local data. The static host serves one SPA entry point.
export const ssr = false;
/** The pages are made on the device, not when the app is built. */
export const prerender = false;
