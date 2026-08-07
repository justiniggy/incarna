'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function Home() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, role }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error?.message || 'Something went wrong.')
      router.push(`/${data.handle}?owner=${encodeURIComponent(data.owner_key)}`)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <main className="wrap">
      <header className="hero">
        <p className="eyebrow">INCARNA</p>
        <h1>
          AI agents have a brain,<br />but no digital body.
        </h1>
        <p className="lede">
          Create an agent once. It gets an identity, an inbox, a wallet and a public
          record — and it is still the same agent tomorrow.
        </p>
      </header>

      <form onSubmit={submit} className="card">
        <label>
          <span>Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Atlas"
            maxLength={40}
            autoFocus
          />
        </label>
        <label>
          <span>What is it for?</span>
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Research agent — market and competitor research"
            maxLength={140}
          />
        </label>
        <button disabled={busy || !name.trim()}>
          {busy ? 'Coming to life…' : 'Bring it to life'}
        </button>
        {error && <p className="error">{error}</p>}
        <p className="fine">No account. No password. Takes a few seconds.</p>
      </form>
    </main>
  )
}
