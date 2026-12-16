import { useEffect, useState } from 'react'
import { ApiError, api, type Progress, type SharedProgress } from './api'
import AuthScreen from './AuthScreen'
import Planner from './Planner'

export default function App() {
  const shareToken = location.pathname.match(/^\/share\/([\w-]+)\/?$/)?.[1]
  return shareToken ? <SharedView token={shareToken} /> : <AccountApp />
}

type Session = { username: string; progress: Progress }

/** Checks who is logged in, then shows either the login screen or that user's planner. */
function AccountApp() {
  const [session, setSession] = useState<Session | null | 'loading'>('loading')
  const [loadError, setLoadError] = useState('')

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) setSession(null)
    else setLoadError('Could not reach the server. Check your connection and reload.')
  }

  const loadUser = async (username: string) => {
    try {
      setSession({ username, progress: await api.getProgress() })
    } catch (err) {
      fail(err)
    }
  }

  useEffect(() => { api.me().then((me) => loadUser(me.username)).catch(fail) }, [])

  if (loadError) return <div className="center-msg">{loadError}</div>
  if (session === 'loading') return <div className="center-msg">Loading…</div>
  if (!session) return <AuthScreen onAuthed={loadUser} />

  return (
    <Planner
      key={session.username}
      username={session.username}
      initial={session.progress}
      onLogout={async () => { await api.logout().catch(() => {}); setSession(null) }}
      onSessionExpired={() => setSession(null)}
    />
  )
}

/** Read-only page a mentor opens from a share link. */
function SharedView({ token }: { token: string }) {
  const [data, setData] = useState<SharedProgress | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getShared(token).then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load'))
  }, [token])

  if (error) return <div className="center-msg">{error}<br /><a href="/">Go to the app</a></div>
  if (!data) return <div className="center-msg">Loading…</div>

  return (
    <Planner
      username={data.username}
      initial={data.progress}
      readOnly
      banner={
        <div className="callout row shared-banner">
          <span>👀 You're viewing <strong>{data.username}</strong>'s progress (read-only{data.includeNotes ? ', notes included' : ''}).
            {data.updatedAt && <> Last updated {new Date(data.updatedAt).toLocaleString()}.</>}</span>
          <a className="link-btn" href="/">Start your own plan →</a>
        </div>
      }
    />
  )
}
