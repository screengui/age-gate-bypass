(() => {
    const { after } = valenced.patcher;
    const { getStore, onFluxEventDispatched } = valenced.discord.flux;

    const touched = new Set();
    let storage;

    const isOn = () => storage?.cache?.enabled !== false;

    function spoof(user) {
        if (!user || typeof user !== "object") return;
        if (Object.getOwnPropertyDescriptor(user, "nsfwAllowed")?.get) return;
        const original = user.nsfwAllowed;
        touched.add(user);
        Object.defineProperty(user, "nsfwAllowed", {
            configurable: true,
            enumerable: true,
            get: () => (isOn() ? true : original),
            set: () => { },
        });
    }

    const define = typeof plugin === "function" ? plugin : globalThis.plugin;

    return define({
        jsonStorage: { load: true, default: { enabled: true } },

        init({ cleanup, jsonStorage, logger }) {
            storage = jsonStorage;

            cleanup(() => {
                for (const user of touched) delete user.nsfwAllowed;
                touched.clear();
            });

            cleanup(getStore("UserStore", UserStore => {
                cleanup(
                    after(UserStore, "getCurrentUser", (_args, ret) => {
                        spoof(ret);
                        return ret;
                    }),
                    after(UserStore, "getUser", (_args, ret) => {
                        if (ret && ret.id === UserStore.getCurrentUserId()) spoof(ret);
                        return ret;
                    })
                );
            }));

            for (const event of [
                "CONNECTION_OPEN",
                "CONNECTION_OPEN_SUPPLEMENTAL",
                "CURRENT_USER_UPDATE",
                "USER_UPDATE",
            ]) {
                cleanup(onFluxEventDispatched(event, payload => {
                    if (payload && payload.user) spoof(payload.user);
                    return payload;
                }));
            }

            logger.log("Age gate bypass active");
        },

        SettingsComponent({ api }) {
            const { TableRowGroup, TableSwitchRow } = valenced.discord.design.Design;
            const { jsx } = valenced.react.ReactJSXRuntime;
            const settings = api.jsonStorage.use();

            return jsx(TableRowGroup, {
                title: "Age Gate Bypass",
                children: jsx(TableSwitchRow, {
                    label: "Skip age verification",
                    subLabel: "Treat your account as NSFW-verified so age restricted channels open directly",
                    value: settings?.enabled ?? true,
                    onValueChange: value => api.jsonStorage.set({ enabled: value }),
                }),
            });
        },
    });
})()
