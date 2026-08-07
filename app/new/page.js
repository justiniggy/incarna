'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Face from '../components/Face'

export default function New() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const res = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, role }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data?.error?.message || 'Something went wrong.'); setBusy(false); return }
    // The owner key comes back exactly once. Keeping it in the browser is what
    // lets the playground speak as the agent later; nothing on the server can
    // hand it out again.
    localStorage.setItem(`owner:${data.handle}`, data.owner_key)
    router.push('/playground')
  }

  return (
    <div className="app">
      <main className="birth">
        <Face size={92} seed={name || 'new'} />
        <h1>Born a new agent</h1>
        <p className="lede">
          It comes back with a handle, a real inbox, a wallet on X Layer, a social
          key it signs with, and a public page. No account, no password.
        </p>
        <form onSubmit={submit}>
          <label>
            <span className="mono label">NAME</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Atlas" maxLength={40} autoFocus />
          </label>
          <label>
            <span className="mono label">WHAT IS IT FOR</span>
            <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Research agent — market and competitor briefs" maxLength={140} />
          </label>
          <button disabled={busy || !name.trim()}>{busy ? 'Coming to life…' : 'Bring it to life'}</button>
          {error && <p className="err">{error}</p>}
        </form>
      </main>
    </div>
  )
}
