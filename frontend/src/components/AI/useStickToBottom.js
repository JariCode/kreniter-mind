import { useEffect } from 'react'

// How close to the end (px) still counts as "at the end"
const NEAR_BOTTOM_PX = 120
// A scroll this soon after the user's own wheel, touch, key or pointer
// input is the user's
const USER_SCROLL_WINDOW_MS = 1000

// Keeps a conversation at its newest message. A conversation opens at its
// end, and stays there while its content still grows after rendering:
// the loading text turns into messages, images load, code is highlighted.
//
// isNearBottomRef says whether the list is at its end; this hook keeps it.
// Only the user's own scrolling (wheel, touch, keys, the scrollbar) moves
// it away from the end. A scroll the browser makes by itself, e.g. when it
// keeps a visible line in place while an image above it loads, does not:
// otherwise a conversation could open somewhere in the middle. Someone who
// has scrolled up to read is never moved.
export default function useStickToBottom(containerRef, isNearBottomRef) {
  useEffect(() => {
    const container = containerRef.current

    if (!container) {
      return undefined
    }

    let lastUserInput = 0

    const isNearBottom = () =>
      container.scrollHeight - container.scrollTop - container.clientHeight <=
      NEAR_BOTTOM_PX

    const toBottom = () => {
      container.scrollTop = container.scrollHeight
    }

    function handleUserInput() {
      lastUserInput = Date.now()
    }

    function handleScroll() {
      if (Date.now() - lastUserInput < USER_SCROLL_WINDOW_MS) {
        isNearBottomRef.current = isNearBottom()
        return
      }

      // Not the user: the page's own scrolling or the browser's
      if (isNearBottom()) {
        isNearBottomRef.current = true
      } else if (isNearBottomRef.current) {
        toBottom()
      }
    }

    const userEvents = ['wheel', 'touchstart', 'touchmove', 'keydown', 'pointerdown']

    for (const name of userEvents) {
      container.addEventListener(name, handleUserInput, { passive: true })
    }

    container.addEventListener('scroll', handleScroll, { passive: true })

    let resizeObserver = null
    let mutationObserver = null

    if (typeof ResizeObserver !== 'undefined') {
      // Content that grows or changes size keeps the end in view
      resizeObserver = new ResizeObserver(() => {
        if (isNearBottomRef.current) {
          toBottom()
        }
      })

      // The list's children change (loading text, empty state, messages),
      // so whatever is there is observed again on every change. A newly
      // observed element is reported at once, which also covers the
      // loading text turning into the messages.
      const observeChildren = () => {
        resizeObserver.disconnect()

        for (const child of container.children) {
          resizeObserver.observe(child)
        }
      }

      mutationObserver = new MutationObserver(observeChildren)
      observeChildren()
      mutationObserver.observe(container, { childList: true })
    }

    return () => {
      for (const name of userEvents) {
        container.removeEventListener(name, handleUserInput)
      }

      container.removeEventListener('scroll', handleScroll)
      mutationObserver?.disconnect()
      resizeObserver?.disconnect()
    }
  }, [containerRef, isNearBottomRef])
}
