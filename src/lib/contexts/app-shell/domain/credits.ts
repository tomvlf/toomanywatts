// SPDX-License-Identifier: Apache-2.0
import credits from './credits.json';

/**
 * Credits: what Too Many Watts is built from and the license each part keeps. credits.json is
 * the one list. Settings shows it, and scripts/finalize.mjs writes the shipped licenses.txt
 * from it: the full text of each license below plus every bundled package's own license file.
 * The build fails if a bundled package is missing here or listed here but no longer bundled.
 */

/** Data shipped with the app or fetched by it, which the athlete sees. */
export interface DataCredit {
	/** The name of the work. */
	readonly name: string;
	/** Who owns it. */
	readonly holder: string;
	/** SPDX id. */
	readonly license: string;
	/** Where it can be found. */
	readonly url: string;
	/** What the app uses it for, in one plain sentence. */
	readonly use: string;
	/** Repository path of an upstream NOTICE file that licenses.txt reproduces. */
	readonly notice?: string;
}

/** A project whose logic was rewritten here; its license applies to that logic. */
export interface PortedCredit extends DataCredit {
	/** Repository path of the upstream license text that licenses.txt reproduces. */
	readonly text?: string;
	/** Where the license text is published, for licenses that are not reproduced. */
	readonly licenseUrl?: string;
}

/** An npm package whose code is in a shipped bundle: the client, a worker or the service worker. */
export interface LibraryCredit {
	/** The name of the package. */
	readonly name: string;
	/** The licence it is shared under. */
	readonly license: string;
	/** Where it can be found. */
	readonly url: string;
}

/** Everything the About page credits: the app, its data sources, ported code and libraries. */
export interface Credits {
	/** This app itself. */
	readonly app: Readonly<{ name: string; license: string; url: string }>;
	/** Data the app shows, such as maps and climbs. */
	readonly data: readonly DataCredit[];
	/** Ideas and calculations taken from other projects. */
	readonly ported: readonly PortedCredit[];
	/** Ready-made code inside the app. */
	readonly libraries: readonly LibraryCredit[];
}

/** The credits, as `credits.json` lists them. */
export const CREDITS: Credits = credits;
