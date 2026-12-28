import { useEffect, useState } from 'react'
import {
  deleteAppData,
  downloadDataExport,
  getDataSummary,
} from '../../api/data'
import { useAppSession } from '../../appSession'

// The file name the backend also uses, by the local date
function exportFileName() {
  const now = new Date()
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')

  return `kreniter-mind-export-${date}.zip`
}

// Hands the downloaded zip to the browser as a file. Nothing is kept: the
// temporary link is removed right away.
function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()

  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function DataSettings() {
  const { restartApp } = useAppSession()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const [loadingSummary, setLoadingSummary] = useState(false)
  const [summaryError, setSummaryError] = useState('')
  const [summary, setSummary] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const dialogOpen = summary !== null

  useEffect(() => {
    if (!dialogOpen) {
      return
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !deleting) {
        setSummary(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [dialogOpen, deleting])

  async function handleExport() {
    try {
      setExporting(true)
      setExportError('')

      const blob = await downloadDataExport()

      saveBlob(blob, exportFileName())
    } catch (error) {
      setExportError(
        error.message || 'The download could not be prepared.'
      )
    } finally {
      setExporting(false)
    }
  }

  async function openDeleteDialog() {
    try {
      setLoadingSummary(true)
      setSummaryError('')
      setDeleteError('')

      setSummary(await getDataSummary())
    } catch (error) {
      setSummaryError(
        error.message || 'Your data could not be loaded.'
      )
    } finally {
      setLoadingSummary(false)
    }
  }

  function closeDeleteDialog() {
    if (!deleting) {
      setSummary(null)
    }
  }

  async function confirmDelete() {
    try {
      setDeleting(true)
      setDeleteError('')

      await deleteAppData()

      // Every view, the timer and the dashboard start from empty, on the
      // Dashboard. Mounts this component again too, so no state is set
      // here after this.
      restartApp()
    } catch (error) {
      setDeleteError(
        error.message || 'Your data could not be deleted.'
      )
      setDeleting(false)
    }
  }

  const contentItems = (summary?.items || []).filter(
    (item) => item.kind === 'content' && item.count > 0
  )

  return (
    <div className="settings-data">
      <div className="settings-data-block">
        <h3>Download your data</h3>
        <p>
          A zip file with everything you have saved: projects, tasks,
          notes, time entries, calendar events, AI conversations,
          notifications, your settings, and the contents of your files.
        </p>

        <button
          id="settings-data-export"
          type="button"
          className="settings-data-button"
          onClick={handleExport}
          disabled={exporting}
        >
          {exporting ? 'Preparing download...' : 'Download my data'}
        </button>

        {exportError && (
          <p
            id="settings-data-export-error"
            className="settings-error"
            role="alert"
          >
            {exportError}
          </p>
        )}
      </div>

      <div className="settings-data-block">
        <h3>Delete app data</h3>
        <p>
          Deletes everything you have saved in Kreniter Mind. Your account
          and settings are kept. To delete your account, open Account
          from the profile menu in the sidebar.
        </p>

        <button
          id="settings-data-delete"
          type="button"
          className="settings-data-button settings-data-delete-button"
          onClick={openDeleteDialog}
          disabled={loadingSummary}
        >
          {loadingSummary ? 'Loading...' : 'Delete all app data'}
        </button>

        {summaryError && (
          <p
            id="settings-data-summary-error"
            className="settings-error"
            role="alert"
          >
            {summaryError}
          </p>
        )}
      </div>

      {dialogOpen && (
        <div
          className="delete-dialog-overlay"
          onClick={closeDeleteDialog}
        >
          <div
            id="settings-data-delete-dialog"
            className="delete-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-data-delete-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="delete-dialog-kicker">
              CONFIRM ACTION
            </span>

            <h3 id="settings-data-delete-dialog-title">
              Delete all app data?
            </h3>

            {contentItems.length > 0 ? (
              <>
                <p>This permanently deletes:</p>

                <ul
                  id="settings-data-delete-list"
                  className="settings-data-delete-list"
                >
                  {contentItems.map((item) => (
                    <li key={item.key}>
                      {item.label}: <strong>{item.count}</strong>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p id="settings-data-delete-empty">
                You have no saved content.
              </p>
            )}

            <p>
              Your saved view choices, dashboard layout and any running
              timer are reset as well.
            </p>

            <p>
              Your account, sign-in and settings, such as the theme, are
              kept.
            </p>

            <p>
              <strong>This action cannot be undone.</strong>
            </p>

            {deleteError && (
              <p
                id="settings-data-delete-error"
                className="settings-error"
                role="alert"
              >
                {deleteError}
              </p>
            )}

            <div className="delete-dialog-actions">
              <button
                id="settings-data-delete-cancel"
                type="button"
                onClick={closeDeleteDialog}
                disabled={deleting}
                autoFocus
              >
                Cancel
              </button>

              <button
                id="settings-data-delete-confirm"
                className="delete-dialog-confirm"
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Delete all data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default DataSettings
