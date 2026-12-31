
				{
					__sveltekit_nbolqv = {
						base: new URL(".", location).pathname.slice(0, -1),
						version: "1798711491790"
					};

					const element = document.currentScript.parentElement;

					import("./_app/immutable/entry/start.0ddJ7PHC.js").then(async (kit) => {
						kit.init(__sveltekit_nbolqv);
						const app = await import("./_app/immutable/entry/app.DHYxU_AY.js");
						kit.start(app, element, {
							node_ids: [0, 17],
							data: [null,null],
							form: null,
							error: null
						});
					});
				}
			