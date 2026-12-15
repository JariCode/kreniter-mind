import { useCallback, useEffect, useState } from 'react'
import { useNotifications } from '../../components/Notifications/useNotifications'
import Sidebar from '../../components/Sidebar/Sidebar'
import Header from '../../components/Header/Header'
import MainContent from '../../components/MainContent/MainContent'
import './Dashboard.css'

function Dashboard() {
  const [activeView, setActiveView] = useState(() => {
    return window.history.state?.activeView || 'dashboard'
  })

  useEffect(() => {
    window.history.replaceState(
      {
        ...window.history.state,
        activeView,
      },
      ''
    )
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