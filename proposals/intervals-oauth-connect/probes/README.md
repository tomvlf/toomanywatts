# Phase 0 probes

This directory holds the phase-0 probe scripts and their recorded outputs, as specified
in [../IMPLEMENTATION.md](../IMPLEMENTATION.md) phase 0. They are added when phase 0
executes (after owner decisions D1–D5). Rules for anything committed here:

- Fake codes and fake client IDs only — never a real authorization code, token, or secret.
- Record response *shapes* (field names, status codes, header names), never values.
- Redact anything sensitive before committing.
