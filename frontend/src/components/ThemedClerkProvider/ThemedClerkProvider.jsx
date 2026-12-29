import { ClerkProvider } from '@clerk/react'
import { useClerkAppearance } from '../../clerkAppearance'
import { SIGN_IN_URL, SIGN_UP_URL } from '../../pages/Auth/useAuthPage'
import { APP_URL, LEGAL_CONTACT_EMAIL } from '../Legal/legal'

// Clerk collects usage data unless the environment variable turns it off
const TELEMETRY = {
  disabled: import.meta.env.VITE_CLERK_TELEMETRY_DISABLED === 'true',
}

// ClerkProvider whose dialogs follow the theme of the app. Signing in, up
// and out and deleting the account all return to the app's own address, which
// is a folder in production. Clerk's own default is the root of the domain.
// The sign-in and sign-up pages are the app's own too, not the Account Portal.
function ThemedClerkProvider({ children }) {
  const clerkAppearance = useClerkAppearance()

  return (
    <ClerkProvider
      appearance={clerkAppearance}
      signInUrl={SIGN_IN_URL}
      signUpUrl={SIGN_UP_URL}
      signInFallbackRedirectUrl={APP_URL}
      signUpFallbackRedirectUrl={APP_URL}
      afterSignOutUrl={APP_URL}
      supportEmail={LEGAL_CONTACT_EMAIL || undefined}
      telemetry={TELEMETRY}
    >
      {children}
    </ClerkProvider>
  )
}

export default ThemedClerkProvider
