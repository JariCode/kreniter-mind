import { useState } from 'react'
import { useBoardColumns } from './useBoardColumns'

// Shown in place of a board or a column-based view when the board columns
// could not be loaded, so a failed load does not look like an empty
// board. className picks the view's own error style.
function ColumnsLoadError({ className }) {
  const { error, refreshColumns } = useBoardColumns()
  const [retrying, setRetrying] = useState(false)

  async function retry() {
    setRetrying(true)

    try {
      await refreshColumns()
    } catch (retryError) {
      console.error('Failed to load board columns:', retryError)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className={`${className} columns-load-error`} role="alert">
      <p>Board columns could not be loaded. {error}</p>

      <button type="button" onClick={retry} disabled={retrying}>
        {retrying ? 'Trying again...' : 'Try again'}
      </button>
    </div>
  )
}

export default ColumnsLoadError
