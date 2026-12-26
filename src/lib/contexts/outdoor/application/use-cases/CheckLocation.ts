// SPDX-License-Identifier: Apache-2.0
/**
 * @file Asks for the phone's position once.
 */

import type { LocationGateway } from '../../domain/ports';
/** Bind a one-off position check for Routes. Only the returned action requests permission. */
export const CheckLocation = (gateway: LocationGateway) => () => gateway.locate();
