import { createContext, useContext } from 'react'

// Lets a view start the signed-in app over without reloading the page:
// every provider and view is mounted again and loads its data afresh,
// and the app opens on the Dashboard. openLegalPage opens the Privacy Policy
// ('privacy') or the Terms of Service ('terms') on top of the current view.
// Provided by App.
export const AppSessionContext = createContext({
  restartApp: () => {},
  openLegalPage: () => {},
})

export function useAppSession() {
  return useContext(AppSessionContext)
}
