import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, api, emptyProgress, type Progress, type ShareInfo } from './api'
import type { ThemeChoice } from './theme'
import { Modal } from './ui'

interface Props {
  username: string
  theme: ThemeChoice
  setTheme: (t: ThemeChoice) => void
  onImport: (p: Progress) => void
  onDeleted: () => void
  onClose: () => void
}

export default function Settings({ username, theme, setTheme, onImport, onDeleted, onClose }: Props) {
  return (
    <Modal title="Settings" onClose={onClose}>
      <Section title="Appearance">
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {(['light', 'dark', 'system'] as const).map((t) => (
            <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? 'on' : ''} onClick={() => setTheme(t)}>
              {t === 'light' ? '☀️ Light' : t === 'dark' ? '🌙 Dark' : '💻 System'}
            </button>
          ))}
        </div>
      </Section>
      <ShareSection />
      <PasswordSection />
      <DataSection username={username} onImport={onImport} />
      <DeleteSection onDeleted={onDeleted} />
    </Modal>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="settings-section"><h3>{title}</h3>{children}</section>
}

function Msg({ ok, text }: { ok: boolean; text: string }) {
  return text ? <div className={`form-msg ${ok ? 'ok' : 'err'}`} role="status">{text}</div> : null
}

function ShareSection() {
  const [info, setInfo] = useState<ShareInfo | null>(null)
  const [msg, setMsg] = useState({ ok: true, text: '' })
  useEffect(() => { api.getShare().then(setInfo).catch(() => setMsg({ ok: false, text: 'Could not load share settings' })) }, [])
  const url = info?.token ? `${location.origin}/share/${info.token}` : ''

  const run = async (fn: () => Promise<ShareInfo | void>, ok: string) => {
    try {
      const r = await fn()
      setInfo(r ?? { token: null, includeNotes: false })
      setMsg({ ok: true, text: ok })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed' })
    }
  }

  return (
    <Section title="Share with a mentor">
      <p className="muted">Anyone with the link can see your progress, read-only. They can't change anything or see your password.</p>
      {info?.token ? (
        <>
          <div className="copy-row">
            <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Share link" />
            <button className="primary" onClick={() => navigator.clipboard.writeText(url).then(() => setMsg({ ok: true, text: 'Link copied' }))}>Copy</button>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={info.includeNotes} onChange={(e) => run(() => api.setShare(e.target.checked), e.target.checked ? 'Notes are now visible to your mentor' : 'Notes are now hidden')} />
            Also show my notes
          </label>
          <div className="btn-row">
            <button className="link-btn" onClick={() => run(() => api.setShare(info.includeNotes, true), 'New link created. The old link no longer works.')}>Create a new link</button>
            <button className="link-btn danger" onClick={() => run(async () => { await api.stopShare() }, 'Sharing turned off')}>Stop sharing</button>
          </div>
        </>
      ) : (
        <button className="primary" disabled={!info} onClick={() => run(() => api.setShare(false), 'Share link created')}>Create share link</button>
      )}
      <Msg {...msg} />
    </Section>
  )
}

function PasswordSection() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [msg, setMsg] = useState({ ok: true, text: '' })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await api.changePassword(current, next)
      setCurrent(''); setNext('')
      setMsg({ ok: true, text: 'Password changed. Other devices were signed out.' })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed' })
    }
  }
  return (
    <Section title="Change password">
      <form className="stack" onSubmit={submit}>
        <input type="password" placeholder="Current password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        <input type="password" placeholder="New password (8+ characters)" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required />
        <button className="primary">Change password</button>
      </form>
      <Msg {...msg} />
    </Section>
  )
}

function DataSection({ username, onImport }: { username: string; onImport: (p: Progress) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState({ ok: true, text: '' })

  const exportFile = async () => {
    try {
      const data = await api.exportProgress()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `fde-progress-${username}-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(a.href)
      setMsg({ ok: true, text: 'Downloaded' })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Export failed' })
    }
  }

  const importFile = async (file: File) => {
    try {
      const json = JSON.parse(await file.text())
      const p = json?.app === 'fde-90-day' ? json.progress : json
      if (!p || typeof p !== 'object' || !('done' in p)) throw new Error('This file is not an FDE progress export')
      if (!confirm('Replace your current progress with this file? Your current progress will be overwritten.')) return
      onImport({ ...emptyProgress(), ...p })
      setMsg({ ok: true, text: 'Imported. Saving…' })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Import failed' })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Section title="Your data">
      <p className="muted">Download everything (progress, notes, links, hours, quiz scores) as a JSON file, or restore from one.</p>
      <div className="btn-row">
        <button className="primary" onClick={exportFile}>Export progress</button>
        <button className="secondary" onClick={() => fileRef.current?.click()}>Import from file…</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
      </div>
      <Msg {...msg} />
    </Section>
  )
}

function DeleteSection({ onDeleted }: { onDeleted: () => void }) {
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState({ ok: true, text: '' })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!confirm('Delete your account and all your progress permanently? This cannot be undone.')) return
    try {
      await api.deleteAccount(password)
      onDeleted()
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : 'Failed' })
    }
  }
  return (
    <Section title="Delete account">
      <p className="muted">Permanently deletes your account, progress, notes and share link. Export your data first if you want to keep it.</p>
      <form className="stack" onSubmit={submit}>
        <input type="password" placeholder="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="danger-btn">Delete my account</button>
      </form>
      <Msg {...msg} />
    </Section>
  )
}
