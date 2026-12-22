import './projects.css'
import type { Account } from '#/server/account'

type Provider = Account['providers'][number]
type Props = {
  readonly account: Account
  readonly isBusy: boolean
  readonly error: string | undefined
  readonly onSignIn: (provider: Provider) => void
  readonly onSignOut: () => void
}

const NAMES: Readonly<Record<Provider, string>> = { github: 'GitHub', google: 'Google' }

/** Says who the projects belong to, and lets guests keep them by signing in. */
export const AccountPanel = ({ account: { name, providers }, isBusy, error, onSignIn, onSignOut }: Props) => (
  <section className="account" aria-label="Account">
    {error !== undefined && <p className="problems" role="alert">{error}</p>}
    {name !== undefined
      ? (
          <>
            <p>Signed in as {name}.</p>
            <div className="row-actions"><button type="button" disabled={isBusy} onClick={onSignOut}>Sign out</button></div>
          </>
        )
      : (
          <>
            <p className="footnote">Your projects belong to this browser. If you clear its cookies, or do not come back for 30 days, you cannot open them again.</p>
            {providers.length > 0 && (
              <>
                <p>Sign in to keep your projects and open them on other devices. The projects you have here move to your account.</p>
                <div className="row-actions">
                  {providers.map((provider) => (
                    <button key={provider} type="button" disabled={isBusy} onClick={() => { onSignIn(provider) }}>Sign in with {NAMES[provider]}</button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
  </section>
)
