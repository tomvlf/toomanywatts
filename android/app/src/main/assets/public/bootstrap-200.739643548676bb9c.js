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
					__sveltekit_18aner8 = {
						base: "",
						version: "1798453662053"
					};

					const element = document.currentScript.parentElement;

					import("/_app/immutable/entry/start.LiRVl5RY.js").then(async (kit) => {
						kit.init(__sveltekit_18aner8);
						const app = await import("/_app/immutable/entry/app.BP5vdi1-.js");
						kit.start(app, element);
					});
				}
			}