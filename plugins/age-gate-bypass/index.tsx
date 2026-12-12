import { Design } from '@valenced/discord/design'
import { getStore } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { after, instead } from '@valenced/patcher'

interface Settings {
    enabled: boolean
}

type Unpatch = () => void

export default plugin<{ jsonStorage: Settings }>({
    jsonStorage: {
        load: true,
        default: { enabled: true },
    },

    init({ cleanup, jsonStorage, logger }) {
        const enabled = () => jsonStorage?.cache?.enabled !== false

        // Nothing here is allowed to throw: a throw in init is a crash loop.
        const guard = (label: string, fn: () => Unpatch | void) => {
            try {
                const unpatch = fn()
                if (typeof unpatch === 'function') cleanup(unpatch)
                logger?.log?.(`patched ${label}`)
            } catch (e) {
                logger?.warn?.(`could not patch ${label}: ${e}`)
            }
        }

        // The bypass itself. Plain assignment, not defineProperty:
        // Discord's user object may not allow redefining nsfwAllowed.
        const patchUserStore = (UserStore: any) => {
            if (typeof UserStore?.getCurrentUser !== 'function') return

            guard('UserStore.getCurrentUser', () =>
                after(UserStore, 'getCurrentUser', (_args, user) => {
                    if (!enabled() || !user || typeof user !== 'object') return user
                    try {
                        user.nsfwAllowed = true
                        user.ageVerificationStatus = 3
                    } catch { /* read-only object, leave it */ }
                    return user
                }),
            )
        }

        // Primary path: store registry.
        guard('UserStore (registry)', () => {
            getStore('UserStore', patchUserStore)
        })

        // Backup path, in case the registry name changes. Double patching is harmless.
        guard('UserStore (finder)', () =>
            getModules(withProps('getCurrentUser', 'getCurrentUserId'), (mod: any) =>
                patchUserStore(mod),
            ),
        )

        // Guild and invite gates, same flags the working plugin clears.
        guard('NSFW guild gates', () =>
            getModules(withProps('isNSFWInvite'), (mod: any) => {
                for (const key of ['isNSFWInvite', 'handleNSFWGuildInvite', 'shouldNSFWGateGuild']) {
                    if (typeof mod?.[key] === 'function') {
                        guard(`NSFWStuff.${key}`, () => instead(mod, key, () => false))
                    }
                }
            }),
        )
    },

    SettingsComponent({ api }) {
        const { TableRowGroup, TableSwitchRow } = Design
        const settings = api.jsonStorage.use()

        return (
            <TableRowGroup title="Age Gate Bypass">
                <TableSwitchRow
                    label="Skip age verification"
                    subLabel="Report your account as NSFW-verified so age restricted channels open directly"
                    value={settings?.enabled ?? true}
                    onValueChange={(value: boolean) => api.jsonStorage.set({ enabled: value })}
                />
            </TableRowGroup>
        )
    },
})
