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
					__sveltekit_15koj7f = {
						base: "",
						version: "1798810243621"
					};

					const element = document.currentScript.parentElement;

					import("/_app/immutable/entry/start.0ddJ7PHC.js").then(async (kit) => {
						kit.init(__sveltekit_15koj7f);
						const app = await import("/_app/immutable/entry/app.BdQIj9ub.js");
						kit.start(app, element);
					});
				}
			}