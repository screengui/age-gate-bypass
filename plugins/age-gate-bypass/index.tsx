import { Design } from '@valenced/discord/design'
import { getStore, onFluxEventDispatched } from '@valenced/discord/flux'
import { after } from '@valenced/patcher'

interface Settings {
    enabled: boolean
}

interface UserStoreLike {
    getCurrentUser(): any
    getUser(id: string): any
    getCurrentUserId(): string
}

export default plugin<{ jsonStorage: Settings }>({
    jsonStorage: {
        load: true,
        default: { enabled: true },
    },

    // init, not start: the patch has to exist before the first channel screen reads the user
    init({ cleanup, jsonStorage, logger }) {
        const enabled = () => jsonStorage.cache?.enabled !== false
        const touched = new Set<any>()

        const spoof = (user: any) => {
            if (!user || typeof user !== 'object') return
            // already a getter (ours, or from an earlier call)
            if (Object.getOwnPropertyDescriptor(user, 'nsfwAllowed')?.get) return

            const original = user.nsfwAllowed
            touched.add(user)
            Object.defineProperty(user, 'nsfwAllowed', {
                configurable: true,
                enumerable: true,
                get: () => (enabled() ? true : original),
                // swallow writes so a settings sync can't flip it back to false
                set: () => { },
            })
        }

        // restore the plain data property when the plugin stops
        cleanup(() => {
            for (const user of touched) delete user.nsfwAllowed
            touched.clear()
        })

        cleanup(
            getStore<UserStoreLike>('UserStore', UserStore => {
                cleanup(
                    after(UserStore, 'getCurrentUser', (_args, ret) => {
                        spoof(ret)
                        return ret
                    }),
                    // some code paths read the user by id instead of getCurrentUser
                    after(UserStore, 'getUser', (_args, ret) => {
                        if (ret && ret.id === UserStore.getCurrentUserId()) spoof(ret)
                        return ret
                    }),
                )
            }),
        )

        // Discord swaps the user object on updates, so re-apply to the fresh one.
        // Returning payload is required here, or the event gets blocked.
        for (const event of ['CONNECTION_OPEN', 'CONNECTION_OPEN_SUPPLEMENTAL', 'CURRENT_USER_UPDATE', 'USER_UPDATE']) {
            cleanup(
                onFluxEventDispatched(event, payload => {
                    if (payload?.user) spoof(payload.user)
                    return payload
                }),
            )
        }

        logger.log('Age gate bypass active')
    },

    SettingsComponent({ api }) {
        const { TableRowGroup, TableSwitchRow } = Design
        const settings = api.jsonStorage.use()

        return (
            <TableRowGroup title="Age Gate Bypass">
                <TableSwitchRow
                    label="Skip age verification"
                    subLabel="Treat your account as NSFW-verified so age restricted channels open directly"
                    value={settings?.enabled ?? true}
                    onValueChange={(value: boolean) => api.jsonStorage.set({ enabled: value })}
                />
            </TableRowGroup>
        )
    },
})
