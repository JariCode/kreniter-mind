import { useEffect, useState } from 'react'
import { highlightLines } from './highlight'

// The text as highlighted lines (see highlight.js), or null while they are
// being made and when the text is shown without highlighting
export default function useHighlightedLines(text, language) {
  const [state, setState] = useState({ text: null, language: null, lines: null })

  useEffect(() => {
    let cancelled = false

    if (!language) {
      return undefined
    }

    highlightLines(text, language).then((lines) => {
      if (!cancelled) {
        setState({ text, language, lines })
      }
    })

    return () => {
      cancelled = true
    }
  }, [text, language])

  return state.text === text && state.language === language ? state.lines : null
}
