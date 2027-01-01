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
					__sveltekit_16yibwe = {
						base: "",
						version: "1798812584385"
					};

					const element = document.currentScript.parentElement;

					const ready = (async () => {
						const kit = await import("/_app/immutable/entry/start.M4LL6zzZ.js");
						kit.init(__sveltekit_16yibwe);
						const app = await import("/_app/immutable/entry/app.C32NXr4q.js");
						return { app, start: (...args) => kit.start(app, ...args) };
					})();

					ready.then(({ app, start }) => {
						start(element);
					});
				}
			}