import { useEffect } from 'react'
import { getLegalPage } from './legal'

// Every element Clerk draws is inside one with a class of this form
const CLERK_ELEMENT = '[class^="cl-"], [class*=" cl-"]'

// Clerk's own links to the legal pages open a new tab. This opens them on top
// of Clerk's form instead, like the links in Settings. The clicks are caught
// at the document, because Clerk draws its dialogs outside the app and draws
// the links again whenever it likes, and in the capture phase, so neither
// Clerk nor the checkbox next to the link gets them. Enter on a link is a
// click too. The middle button and the context menu are not, so they still
// open a new tab.
export function useClerkLegalLinks(onOpenPage) {
  useEffect(() => {
    function handleClick(event) {
      const link = event.target.closest?.('a[href]')

      if (!link || !link.closest(CLERK_ELEMENT)) {
        return
      }

      const page =
        link.origin === window.location.origin && getLegalPage(link.pathname)

      if (!page) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      // The focus returns to the focused element when the dialog closes, and
      // Safari does not focus a clicked link
      link.focus({ preventScroll: true })
      onOpenPage(page)
    }

    document.addEventListener('click', handleClick, true)

    return () => document.removeEventListener('click', handleClick, true)
  }, [onOpenPage])
}
