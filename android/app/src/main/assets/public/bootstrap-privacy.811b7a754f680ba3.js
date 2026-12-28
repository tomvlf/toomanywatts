
				{
					__sveltekit_18aner8 = {
						base: new URL(".", location).pathname.slice(0, -1),
						version: "1798453662053"
					};

					const element = document.currentScript.parentElement;

					import("./_app/immutable/entry/start.LiRVl5RY.js").then(async (kit) => {
						kit.init(__sveltekit_18aner8);
						const app = await import("./_app/immutable/entry/app.BP5vdi1-.js");
						kit.start(app, element, {
							node_ids: [0, 17],
							data: [null,null],
							form: null,
							error: null
						});
					});
				}
			