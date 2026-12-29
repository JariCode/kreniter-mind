import { useCallback, useEffect, useState } from 'react'
import { useNotifications } from '../../components/Notifications/useNotifications'
import Sidebar from '../../components/Sidebar/Sidebar'
import Header from '../../components/Header/Header'
import MainContent from '../../components/MainContent/MainContent'
import { APP_URL, getLegalPage, isLegalPage } from '../Legal/legal'
import './Dashboard.css'

function Dashboard() {
  const [activeView, setActiveView] = useState(() => {
    // The legal pages have their own addresses, which come first.
    // Clerk returns to the Account page's hash address without the state,
    // e.g. after connecting a Google account
    return (
      getLegalPage(window.location.pathname) ||
      window.history.state?.activeView ||
      (window.location.hash.startsWith('#/') ? 'account' : 'dashboard')
    )
  })

  // The Account page keeps its open subpage in the hash. Clerk adds a
  // history entry without the view for each subpage, so the view is saved
  // again. Other views have no hash. Leaving a legal page also leaves its
  // address.
  useEffect(() => {
    function saveView() {
      const { hash, pathname, search } = window.location
      const address =
        getLegalPage(pathname) && !isLegalPage(activeView)
          ? APP_URL
          : pathname + search

      window.history.replaceState(
        {
          ...window.history.state,
          activeView,
        },
        '',
        activeView === 'account' ? address + (hash || '#/') : address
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