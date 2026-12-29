import { ClerkProvider } from '@clerk/react'
import { useClerkAppearance } from '../../clerkAppearance'
import { APP_URL } from '../Legal/legal'

// ClerkProvider whose dialogs follow the theme of the app. Signing in, up
// and out and deleting the account all return to the app's own address, which
// is a folder in production. Clerk's own default is the root of the domain.
function ThemedClerkProvider({ children }) {
  const clerkAppearance = useClerkAppearance()

  return (
    <ClerkProvider
      appearance={clerkAppearance}
      signInFallbackRedirectUrl={APP_URL}
      signUpFallbackRedirectUrl={APP_URL}
      afterSignOutUrl={APP_URL}
    >
      {children}
    </ClerkProvider>
  )
}

export default ThemedClerkProvider
