import { ClerkProvider } from '@clerk/react'
import { useClerkAppearance } from '../../clerkAppearance'

// ClerkProvider whose dialogs follow the theme of the app
function ThemedClerkProvider({ children }) {
  const clerkAppearance = useClerkAppearance()

  return (
    <ClerkProvider appearance={clerkAppearance}>
      {children}
    </ClerkProvider>
  )
}

export default ThemedClerkProvider
