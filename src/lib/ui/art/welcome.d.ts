// SPDX-License-Identifier: Apache-2.0
/** A box on the page, in pixels. */
export type WelcomeBox = Readonly<{ x: number; y: number; w: number; h: number }>;

/** The two landscapes of the welcome page. */
export const WELCOME: Readonly<{
	/** Behind the first words and the phone. */
	opening: (
		room: Readonly<{ w: number; h: number; big: boolean; words: WelcomeBox; phone: WelcomeBox }>
	) => string;
	/** Behind the four steps at the end. */
	evening: (
		room: Readonly<{
			w: number;
			h: number;
			big: boolean;
			steps: readonly WelcomeBox[];
			title: WelcomeBox;
			button: WelcomeBox;
			/** Where the words of the last steps end. */
			last: number;
		}>
	) => string;
}>;
