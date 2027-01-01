function isFirstVisit(root) {
	try {
		const known =
			Object.keys(localStorage).some((key) => key.startsWith('tmw')) ||
			!!navigator.serviceWorker?.controller ||
			!!(/** @type {any} */ (globalThis).Capacitor?.isNativePlatform?.()) ||
			matchMedia('(display-mode: standalone)').matches;
		localStorage.setItem('tmw.welcome', 'seen');
		return !known && location.pathname === root;
	} catch {
		return false;
	}
}
if (isFirstVisit('/')) location.replace('/welcome');
else {
				{
					__sveltekit_15nv2re = {
						base: "",
						version: "1798842884147"
					};

					const element = document.currentScript.parentElement;

					const ready = (async () => {
						const kit = await import("/_app/immutable/entry/start.C_JQZzxi.js");
						kit.init(__sveltekit_15nv2re);
						const app = await import("/_app/immutable/entry/app.D0W6VzOr.js");
						return { app, start: (...args) => kit.start(app, ...args) };
					})();

					ready.then(({ app, start }) => {
						start(element);
					});
				}
			}