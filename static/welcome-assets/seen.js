// SPDX-License-Identifier: Apache-2.0
// From now on the app's address opens the app (scripts/first-visit.mjs).
try {
	localStorage.setItem('tmw.welcome', 'seen');
} catch {
	// Blocked storage: the app then never sends anybody here.
}
