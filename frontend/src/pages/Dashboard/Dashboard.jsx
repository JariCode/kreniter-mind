import { useCallback, useEffect, useState } from 'react'
import { useNotifications } from '../../components/Notifications/useNotifications'
import Sidebar from '../../components/Sidebar/Sidebar'
import Header from '../../components/Header/Header'
import MainContent from '../../components/MainContent/MainContent'
import './Dashboard.css'

function Dashboard() {
  const [activeView, setActiveView] = useState(() => {
    // Clerk returns to the Account section's hash address without the state,
    // e.g. after connecting a Google account
    return (
      window.history.state?.activeView ||
      (window.location.hash.startsWith('#/') ? 'settings' : 'dashboard')
    )
  })

  // The Account section in Settings keeps its page in the hash. Clerk adds a
  // history entry without the view for each page, so the view is saved
  // again. Other views have no hash.
  useEffect(() => {
    function saveView() {
      const { hash, pathname, search } = window.location

      window.history.replaceState(
        {
          ...window.history.state,
          activeView,
        },
        '',
        activeView === 'settings' ? hash || '#/' : pathname + search
      )
    }

    saveView()
    window.addEventListener('hashchange', saveView)

    return () => {
      window.removeEventListener('hashchange', saveView)
    }
  }, [activeView])

  const handleViewChange = useCallback((view) => {
    window.history.replaceState(
      {
        ...window.history.state,
        activeView: view,
      },
      ''
    )

    setActiveView(view)
  }, [])

  // A click on a notification opens its view
  const { setNavigateHandler } = useNotifications()

  useEffect(() => {
    setNavigateHandler(handleViewChange)

    return () => setNavigateHandler(null)
  }, [setNavigateHandler, handleViewChange])

  return (
    <div className="dashboard">
      <Sidebar
        activeView={activeView}
        onViewChange={handleViewChange}
      />

      <div className="dashboard-main">
        <Header />
        <MainContent
          activeView={activeView}
          onViewChange={handleViewChange}
        />
      </div>
    </div>
  )
}

export default Dashboard