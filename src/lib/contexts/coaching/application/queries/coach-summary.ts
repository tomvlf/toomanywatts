// SPDX-License-Identifier: Apache-2.0
/**
 * @file Counts the days to the goal.
 */

import { calendarDayDiff } from '$lib/shared-kernel/calendar-core';

/** Whole days from today to the goal; negative once the goal has passed. */
export const daysUntil = (goalDate: string, today: string) => calendarDayDiff(today, goalDate);
