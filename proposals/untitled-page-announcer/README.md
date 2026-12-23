# "untitled page" text at the bottom of every page — investigation and fix

Status: **investigated and fixed** on 2026-12-23. One production file changed:
`src/routes/base.css` (+14 lines). No CSP change.

## Symptom

After any in-app (client-side) navigation, the text `untitled page` appeared at the bottom of
the page content in Firefox. Not present in Chromium.

## Root cause

- SvelteKit's root component renders a route announcer (`#svelte-announcer`, an `aria-live`
  region for screen readers). After a client-side navigation it sets its text to
  `document.title || 'untitled page'`. No page sets a `<title>`, so the text is always
  `untitled page`.
- The announcer is meant to be visually hidden **only** by a static inline `style` attribute in
  SvelteKit's template.
- The app's CSP (`default-src 'self'`, no `style-src`, added by `scripts/finalize.mjs`) blocks
  inline style attributes. Firefox enforces `style-src-attr` strictly and drops the attribute,
  so the div renders as a normal visible block with the text at the end of the content.
  Chromium reports the violation but still applies the attribute, which is why the bug was
  Firefox-only.

## Fix

Hide `#svelte-announcer` from the app's own stylesheet (`src/routes/base.css`), mirroring
SvelteKit's inline style. External same-origin stylesheets are allowed by the CSP, so the CSP
is untouched and the announcer stays in the accessibility tree for the aria-live announcement.

## Verification

- Firefox console on the production build shows `style-src-attr` violations for the announcer's
  inline style (probe: `probe.mjs` in this folder, Chromium variant).
- Chromium probe that removes the `style` attribute to simulate Firefox: before the fix the
  announcer became a visible 1040x25 px block at the bottom of the content; after the fix it
  stays 1x1 px, clipped, hidden.
- `npx vitest run tests/agentic` (55 tests, incl. the base.css convention checks) passes;
  `svelte-check` reports 0 errors. The 5 eslint errors in
  `proposals/athlete-page-redesign/prototypes/shared/kit.js` are pre-existing and unrelated.
