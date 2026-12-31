function isFirstVisit(root) {
	try {
		const known =
			Object.keys(localStorage).some((key) => key.startsWith('tmw')) ||
			!!navigator.serviceWorker?.controller ||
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
					__sveltekit_nbolqv = {
						base: "",
						version: "1798711491790"
					};

					const element = document.currentScript.parentElement;

					import("/_app/immutable/entry/start.0ddJ7PHC.js").then(async (kit) => {
						kit.init(__sveltekit_nbolqv);
						const app = await import("/_app/immutable/entry/app.DHYxU_AY.js");
						kit.start(app, element);
					});
				}
			}