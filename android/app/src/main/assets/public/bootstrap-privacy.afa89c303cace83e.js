
				{
					__sveltekit_15nv2re = {
						base: new URL(".", location).pathname.slice(0, -1),
						version: "1798842884147"
					};

					const element = document.currentScript.parentElement;

					const ready = (async () => {
						const kit = await import("./_app/immutable/entry/start.C_JQZzxi.js");
						kit.init(__sveltekit_15nv2re);
						const app = await import("./_app/immutable/entry/app.D0W6VzOr.js");
						return { app, start: (...args) => kit.start(app, ...args) };
					})();

					ready.then(({ app, start }) => {
						start(element, {
							node_ids: [0, 18],
							data: [null,null],
							form: null,
							error: null
						});
					});
				}
			