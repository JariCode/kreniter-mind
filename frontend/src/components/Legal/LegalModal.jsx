import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { LEGAL_LAST_UPDATED } from './legal'
import PrivacyPolicy from './PrivacyPolicy'
import TermsOfService from './TermsOfService'
import './Legal.css'

const PAGES = {
  privacy: { title: 'Privacy Policy', Content: PrivacyPolicy },
  terms: { title: 'Terms of Service', Content: TermsOfService },
}

const FOCUSABLE = 'button, a[href], [tabindex="0"]'

// Where the focus returns to. Clerk may have drawn its form again meanwhile:
// then to the new link with the same address.
function findOpener(opener, dialog) {
  if (!opener?.href || opener.isConnected) {
    return opener
  }

  return [...document.links].find(
    (link) => link.href === opener.href && !dialog.contains(link)
  )
}

// The Privacy Policy or the Terms of Service on top of the current view.
// showModal() makes everything outside the dialog inert: it cannot be
// focused, clicked or read by a screen reader. Directly in the body, because
// Clerk's dialogs make the app's own element inert while they are open.
function LegalModal({ page, onOpenPage, onClose }) {
  const { title, Content } = PAGES[page]
  const dialogRef = useRef(null)
  const contentRef = useRef(null)
  const pressedOutsideRef = useRef(false)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    const opener = document.activeElement
    const root = document.documentElement

    // The page behind loses its scrollbar while the dialog is open. Its room
    // is kept, so the page does not move sideways.
    if (window.innerWidth > root.clientWidth) {
      root.style.scrollbarGutter = 'stable'
    }

    dialog.showModal()

    return () => {
      dialog.close()
      root.style.scrollbarGutter = ''
      findOpener(opener, dialog)?.focus({ preventScroll: true })
    }
  }, [])

  // When the dialog opens, and when it changes from one page to the other:
  // from the top, with the focus on the dialog itself
  useLayoutEffect(() => {
    contentRef.current.scrollTop = 0
    dialogRef.current.focus({ preventScroll: true })
  }, [page])

  // The browser can close the dialog in other ways than the Esc key, e.g.
  // with the back gesture on Android
  useLayoutEffect(() => {
    const dialog = dialogRef.current

    function handleCancel(event) {
      event.preventDefault()
      onClose()
    }

    function handleClosed() {
      if (!dialog.open) {
        onClose()
      }
    }

    dialog.addEventListener('cancel', handleCancel)
    dialog.addEventListener('close', handleClosed)

    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      dialog.removeEventListener('close', handleClosed)
    }
  }, [onClose])

  // Caught before anything else gets it, so Esc closes only this dialog and
  // not Clerk's form or a menu of the view below
  useLayoutEffect(() => {
    function handleEscape(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        onClose()
      }
    }

    window.addEventListener('keydown', handleEscape, true)

    return () => window.removeEventListener('keydown', handleEscape, true)
  }, [onClose])

  function handleKeyDown(event) {
    if (event.key !== 'Tab') {
      return
    }

    // Tab goes around inside the dialog
    const elements = [...dialogRef.current.querySelectorAll(FOCUSABLE)]
    const first = elements[0]
    const last = elements[elements.length - 1]
    const current = document.activeElement

    if (event.shiftKey && (current === first || current === dialogRef.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && current === last) {
      event.preventDefault()
      first.focus()
    }
  }

  // Only the area around the dialog has the dialog itself as the target.
  // The press must start there too, so selecting text does not close it.
  function handleMouseDown(event) {
    pressedOutsideRef.current = event.target === dialogRef.current
  }

  function handleClick(event) {
    if (pressedOutsideRef.current && event.target === dialogRef.current) {
      onClose()
    }
  }

  return createPortal(
    <dialog
      id={`legal-${page}`}
      ref={dialogRef}
      className="legal-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
    >
      <div className="legal-modal-panel">
        <div className="legal-modal-header">
          <div>
            <div className="legal-modal-kicker">LEGAL</div>
            <h2 id="legal-modal-title">{title}</h2>
          </div>

          <button
            id="legal-modal-close"
            type="button"
            className="legal-modal-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {/* In the tab order, so it can be scrolled with the keyboard */}
        <div
          id="legal-modal-content"
          ref={contentRef}
          className="legal-modal-content"
          role="region"
          aria-labelledby="legal-modal-title"
          tabIndex={0}
        >
          <p id="legal-last-updated">Last updated: {LEGAL_LAST_UPDATED}</p>
          <Content onOpenPage={onOpenPage} />
        </div>
      </div>
    </dialog>,
    document.body
  )
}

export default LegalModal
