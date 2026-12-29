import { legalPageUrl } from './legal'

// A link to a legal page that opens it on top of the current view, without
// loading the page again and never in a new tab, also with Ctrl or Shift.
function LegalLink({ page, onOpenPage, children, ...props }) {
  function handleClick(event) {
    event.preventDefault()
    // Safari does not focus a clicked link, and the focus returns to the
    // focused element when the dialog closes
    event.currentTarget.focus()
    onOpenPage(page)
  }

  return (
    <a {...props} href={legalPageUrl(page)} onClick={handleClick}>
      {children}
    </a>
  )
}

export default LegalLink
