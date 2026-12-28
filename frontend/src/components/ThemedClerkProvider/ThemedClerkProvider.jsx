import { ClerkProvider } from '@clerk/react'
import { useClerkAppearance } from '../../clerkAppearance'

// ClerkProvider whose dialogs follow the theme of the app. Signing out and
// deleting the account return to the app's own address, the landing page.
function ThemedClerkProvider({ children }) {
  const clerkAppearance = useClerkAppearance()

  return (
    <ClerkProvider
      appearance={clerkAppearance}
      afterSignOutUrl={import.meta.env.BASE_URL}
    >
      {children}
    </ClerkProvider>
  )
}

export default ThemedClerkProvider
