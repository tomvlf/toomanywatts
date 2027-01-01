function isFirstVisit(root) {
	try {
		const known =
			Object.keys(localStorage).some((key) => key.startsWith('tmw')) ||
			!!navigator.serviceWorker?.controller ||
			!!globalThis.Capacitor?.isNativePlatform?.() ||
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
					__sveltekit_1mcelo3 = {
						base: "",
						version: "1798808576115"
					};

					const element = document.currentScript.parentElement;

					import("/_app/immutable/entry/start.0ddJ7PHC.js").then(async (kit) => {
						kit.init(__sveltekit_1mcelo3);
						const app = await import("/_app/immutable/entry/app.DMa90M4L.js");
						kit.start(app, element);
					});
				}
			}