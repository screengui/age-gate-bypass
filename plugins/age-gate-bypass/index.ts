import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'

const HISTORY = 0x10000

export default plugin({
    start({ cleanup, logger }) {
        let userStore: any = null
        let stopped = false

        const guard = (label: string, fn: () => any) => {
            try {
                const off = fn()
                if (typeof off === 'function') cleanup(off)
            } catch (e) {
                logger?.warn?.(`${label}: ${e}`)
            }
        }

        // --- user flags, re-asserted so nothing resets them ---
        const flagUser = () => {
            if (stopped) return
            try {
                userStore ??= Stores.UserStore
                const user = userStore?.getCurrentUser?.()
                if (!user || typeof user !== 'object') return
                if (user.nsfwAllowed !== true) user.nsfwAllowed = true
                if (user.ageVerificationStatus !== 3) user.ageVerificationStatus = 3
            } catch { /* store not ready */ }
        }

        // --- strip the READ_MESSAGE_HISTORY deny Discord adds for unverified accounts ---
        const stripHistory = (channel: any) => {
            try {
                if (!channel?.nsfw) return
                const overwrites = channel.permission_overwrites
                if (!Array.isArray(overwrites)) return

                if (overwrites.length === 0) {
                    overwrites.push({
                        allow: '0',
                        deny: String(HISTORY),
                        id: channel.guild_id ?? '0',
                        type: 0,
                    })
                    return
                }

                for (const o of overwrites) {
                    if (!o) continue
                    const deny = parseInt(o.deny, 10) || 0
                    if (deny & HISTORY) o.deny = String(deny & ~HISTORY)
                }
            } catch { /* malformed channel */ }
        }

        const handlers: Record<string, (p: any) => void> = {
            READY: p => {
                const d = p?.data ?? p
                const u = d?.user
                if (u) {
                    u.nsfw_allowed = true
                    u.age_verification_status = 3
                    u.nsfwAllowed = true
                    u.ageVerificationStatus = 3
                }
                for (const guild of d?.guilds ?? [])
                    for (const channel of guild?.channels ?? []) stripHistory(channel)
            },
            USER_UPDATE: p => {
                const u = p?.user ?? p?.data
                if (!u) return
                u.nsfw_allowed = true
                u.age_verification_status = 3
                u.nsfwAllowed = true
                u.ageVerificationStatus = 3
            },
            CHANNEL_CREATE: p => stripHistory(p?.channel ?? p?.data),
            CHANNEL_UPDATE: p => stripHistory(p?.channel ?? p?.data),
        }

        for (const [event, fn] of Object.entries(handlers)) {
            cleanup(
                onFluxEventDispatched(event, payload => {
                    try { fn(payload) } catch { /* never block the event */ }
                    return payload
                }),
            )
        }

        // --- the 403 on message history: resolve empty instead of hanging ---
        guard('messages', () =>
            getModules(withProps('fetchMessages'), (mod: any) => {
                for (const key of Object.keys(mod ?? {})) {
                    if (!key.startsWith('fetchMessages')) continue
                    if (typeof mod[key] !== 'function') continue
                    guard(`Messages.${key}`, () =>
                        instead(mod, key, async (args, original) => {
                            try {
                                return await original(...args)
                            } catch {
                                return { messages: [], hasMoreAfter: false, hasMoreBefore: false }
                            }
                        }),
                    )
                }
            }),
        )

        const first = setTimeout(flagUser, 0)
        const timer = setInterval(flagUser, 10000)
        cleanup(() => {
            stopped = true
            clearTimeout(first)
            clearInterval(timer)
        })
    },
})
