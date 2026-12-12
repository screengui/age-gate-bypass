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

                if (user.nsfwAllowed !== true) user.nsfwAllowed = true
                if (user.ageVerificationStatus !== 3) user.ageVerificationStatus = 3
            } catch { /* store not ready, next tick */ }
        }

        // return from start immediately, touch nothing during boot
        const first = setTimeout(apply, 0)
        const timer = setInterval(apply, 5000)

        cleanup(() => {
            stopped = true
            clearTimeout(first)
            clearInterval(timer)
        })

        for (const event of ['CONNECTION_OPEN', 'CURRENT_USER_UPDATE']) {
            cleanup(
                onFluxEventDispatched(event, payload => {
                    // write after the dispatch settles, not during it
                    setTimeout(apply, 0)
                    return payload
                }),
            )
        }
    },
})
