import { useState } from 'react'
import { signOut, startSignIn } from '#/server/account'

/** Signing in and out. Both load a new page, so nothing of the previous user stays in memory. */
export const useAccount = () => {
  const [isLeaving, setIsLeaving] = useState(false)
  const [accountError, setAccountError] = useState<string>()
  const go = async (findAddress: () => Promise<string | undefined>, problem: string) => {
    setIsLeaving(true)
    setAccountError(undefined)
    const address = await findAddress().catch((error: unknown) => {
      console.error('The account request failed', error)
      return undefined
    })
    if (address !== undefined) {
      window.location.assign(address)
      return
    }
    setIsLeaving(false)
    setAccountError(problem)
  }
  return {
    isLeaving, accountError,
    enter: (provider: 'github' | 'google') => { void go(() => startSignIn({ data: { provider } }), 'Signing in is not available at the moment. Try again later.') },
    leave: () => { void go(async () => ((await signOut()) ? '/projects' : undefined), 'You could not be signed out. Try again.') },
  }
}
