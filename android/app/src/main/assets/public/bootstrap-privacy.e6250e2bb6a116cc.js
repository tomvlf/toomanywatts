
				{
					__sveltekit_15koj7f = {
						base: new URL(".", location).pathname.slice(0, -1),
						version: "1798810243621"
					};

					const element = document.currentScript.parentElement;

					import("./_app/immutable/entry/start.0ddJ7PHC.js").then(async (kit) => {
						kit.init(__sveltekit_15koj7f);
						const app = await import("./_app/immutable/entry/app.BdQIj9ub.js");
						kit.start(app, element, {
							node_ids: [0, 17],
							data: [null,null],
							form: null,
							error: null
						});
					});
				}
			