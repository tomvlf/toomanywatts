
				{
					__sveltekit_1mcelo3 = {
						base: new URL(".", location).pathname.slice(0, -1),
						version: "1798808576115"
					};

					const element = document.currentScript.parentElement;

					import("./_app/immutable/entry/start.0ddJ7PHC.js").then(async (kit) => {
						kit.init(__sveltekit_1mcelo3);
						const app = await import("./_app/immutable/entry/app.DMa90M4L.js");
						kit.start(app, element, {
							node_ids: [0, 17],
							data: [null,null],
							form: null,
							error: null
						});
					});
				}
			