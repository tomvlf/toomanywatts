# Research probes

This directory holds the probe script and its recorded output for
[../README.md](../README.md) §2a. Rules for anything committed here:

- Fake codes, tokens and client IDs only — never a real authorization code, token, or secret.
- Record response *shapes* (status codes, header names, JSON field names, OAuth error
  codes), never values that could be sensitive.
- Redact anything sensitive before committing.

Run: `node probe-strava-endpoints.mjs` (Node >= 24, no dependencies).
