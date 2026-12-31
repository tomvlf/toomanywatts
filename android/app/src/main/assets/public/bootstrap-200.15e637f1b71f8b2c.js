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
					__sveltekit_u12zlk = {
						base: "",
						version: "1798711210718"
					};

					const element = document.currentScript.parentElement;

					import("/_app/immutable/entry/start.0ddJ7PHC.js").then(async (kit) => {
						kit.init(__sveltekit_u12zlk);
						const app = await import("/_app/immutable/entry/app.Dua7jubC.js");
						kit.start(app, element);
					});
				}
			}