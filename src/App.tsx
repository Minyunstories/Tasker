import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './app/Layout'
import { useIsPhone } from './app/useIsPhone'
import { useTodos } from './app/useTodos'
import { BoardPage } from './board/BoardPage'
import { useCalendarMirror } from './calendar/useCalendarMirror'
import { ListPage } from './pages/ListPage'
import { ListsPage } from './pages/ListsPage'
import { NewPage } from './pages/NewPage'
import { ReviewPage } from './pages/ReviewPage'
import { SearchPage } from './pages/SearchPage'
import { TodayPage } from './pages/TodayPage'
import { WeekPage } from './pages/WeekPage'
import { SettingsPage } from './settings/SettingsPage'
import { BLOCKED_EVENT } from './storage/db'

export function AppRoutes() {
  const data = useTodos()
  const blocked = useBlocked()
  const phone = useIsPhone()
  useCalendarMirror(data)
  if (!data.loaded) {
    return blocked ? (
      <p className="blocked-notice" role="alert">
        Die App ist noch in einem anderen Fenster oder Tab mit einer älteren Version geöffnet. Bitte schließe es, dann geht es hier weiter.
      </p>
    ) : null
  }

  return (
    <Layout data={data}>
      <Routes>
        <Route path="/" element={phone ? <NewPage data={data} /> : <Navigate to="/heute" replace />} />
        <Route path="/heute" element={<TodayPage data={data} />} />
        <Route path="/woche" element={<WeekPage data={data} />} />
        <Route path="/listen" element={phone ? <ListsPage data={data} /> : <Navigate to="/liste/eingang" replace />} />
        <Route path="/liste/:id" element={<ListPage data={data} />} />
        <Route path="/board/:id" element={<BoardPage data={data} />} />
        <Route path="/suche" element={<SearchPage data={data} />} />
        <Route path="/rueckblick" element={<ReviewPage data={data} />} />
        <Route path="/einstellungen" element={<SettingsPage data={data} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

function useBlocked(): boolean {
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    const onBlocked = () => setBlocked(true)
    window.addEventListener(BLOCKED_EVENT, onBlocked)
    return () => window.removeEventListener(BLOCKED_EVENT, onBlocked)
  }, [])
  return blocked
}
