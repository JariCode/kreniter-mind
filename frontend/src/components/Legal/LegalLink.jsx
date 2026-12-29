import { legalPageUrl } from './legal'

// A link to a legal page that opens it on top of the current view, without
// loading the page again. Opening it in a new tab works as with any link.
function LegalLink({ page, onOpenPage, children, ...props }) {
  function handleClick(event) {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }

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
