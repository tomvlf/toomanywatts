// SPDX-License-Identifier: Apache-2.0

/** Whole UTC days from today to the goal; negative once the goal has passed. */
export const daysUntil = (goalDate: string, today: string) =>
	Math.round((Date.parse(`${goalDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
