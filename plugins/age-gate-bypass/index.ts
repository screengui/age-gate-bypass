import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'

export default plugin({
    start({ cleanup }) {
        let userStore: any = null
        let stopped = false

        const apply = () => {
            if (stopped) return
            try {
                userStore ??= Stores.UserStore
                const user = userStore?.getCurrentUser?.()
                if (!user || typeof user !== 'object') return

                // only nsfwAllowed. ageVerificationStatus made the channel reload forever
                if (user.nsfwAllowed !== true) user.nsfwAllowed = true
            } catch { /* store not ready, next tick */ }
        }

        const first = setTimeout(apply, 0)
        const timer = setInterval(apply, 10000)

        cleanup(() => {
            stopped = true
            clearTimeout(first)
            clearInterval(timer)
        })

        for (const event of ['CONNECTION_OPEN', 'CURRENT_USER_UPDATE', 'CHANNEL_SELECT']) {
            cleanup(
                onFluxEventDispatched(event, payload => {
                    setTimeout(apply, 0)
                    return payload
                }),
            )
        }
    },
})
