
				{
					__sveltekit_8m3n76 = {
						base: new URL(".", location).pathname.slice(0, -1),
						version: "1798813091046"
					};

					const element = document.currentScript.parentElement;

					const ready = (async () => {
						const kit = await import("./_app/immutable/entry/start.M4LL6zzZ.js");
						kit.init(__sveltekit_8m3n76);
						const app = await import("./_app/immutable/entry/app.CMwuAU4Y.js");
						return { app, start: (...args) => kit.start(app, ...args) };
					})();

					ready.then(({ app, start }) => {
						start(element, {
							node_ids: [0, 17],
							data: [null,null],
							form: null,
							error: null
						});
					});
				}
			