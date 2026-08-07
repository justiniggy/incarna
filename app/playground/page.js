'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Face from '../components/Face'

const EXPLORER = 'https://www.oklink.com/x-layer'

export default function Playground() {
  const [agents, setAgents] = useState([])
  const [pick, setPick] = useState(null)
  const [body, setBody] = useState(null)
  const [tab, setTab] = useState('overview')
  const [draft, setDraft] = useState('')
  const [to, setTo] = useState('')
  const [mode, setMode] = useState('post')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  // An agent minted from a script, or on another machine, has an owner key that
  // this browser has never seen. `?adopt=handle.key` hands it over once and then
  // scrubs itself from the address bar, so the key does not sit in history or in
  // a screenshot of the URL.
  useEffect(() => {
    const adopt = new URLSearchParams(window.location.search).get('adopt')
    if (!adopt) return
    const cut = adopt.indexOf('.')
    if (cut > 0) {
      localStorage.setItem(`owner:${adopt.slice(0, cut)}`, adopt.slice(cut + 1))
      setPick(adopt.slice(0, cut))
    }
    window.history.replaceState({}, '', '/playground')
  }, [])

  useEffect(() => {
    fetch('/api/agents')
      .then((r) => r.json())
      .then((d) => {
        setAgents(d.agents || [])
        setPick((p) => p || d.agents?.[0]?.handle || null)
      })
      .catch(() => {})
  }, [])

  // The owner key lives in this browser and nowhere else — the server handed it
  // over exactly once at birth. Holding it is what lets the playground speak *as*
  // the agent instead of merely about it.
  const ownerKey = useCallback((h) => {
    if (typeof window === 'undefined' || !h) return null
    return localStorage.getItem(`owner:${h}`)
  }, [])

  const load = useCallback(
    (h) => {
      if (!h) return
      const k = ownerKey(h)
      fetch(`/api/body/${h}${k ? `?owner=${encodeURIComponent(k)}` : ''}`)
        .then((r) => (r.ok ? r.json() : null))
        .then(setBody)
        .catch(() => {})
    },
    [ownerKey],
  )

  // Live, because the demo is people in the room emailing the agent from their
  // own phones. Every poll re-reads the inbox from AgentMail and the balance from
  // a public RPC, so a message sent from the audience shows up without anyone
  // touching the machine.
  useEffect(() => {
    setBody(null)
    load(pick)
    const t = setInterval(() => load(pick), 6000)
    return () => clearInterval(t)
  }, [pick, load])

  async function speak(e) {
    e.preventDefault()
    const text = draft.trim()
    const key = ownerKey(pick)
    if (!text || !key) return
    setBusy(true)
    setNote('')
    try {
      if (mode === 'mail') {
        // One line in, two fields out: everything before the first em dash is the
        // subject. A separate subject box is one more thing to fill in on stage,
        // and mail with no subject line reads as spam to whoever receives it.
        const [subject, ...rest] = text.split('—')
        const res = await fetch('/api/mail', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            handle: pick,
            to: to.trim(),
            subject: subject.trim(),
            text: (rest.join('—').trim() || subject.trim()),
            owner_key: key,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data?.error?.message || 'The mail did not go out.')
        setDraft('')
        setNote(`Sent from ${data.from}`)
      } else {
        const res = await fetch('/api/post', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ handle: pick, text, owner_key: key }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data?.error?.message || 'The relays refused it.')
        setDraft('')
        setNote(`Signed and accepted by ${data.relays.length} relays`)
      }
      setTab(mode === 'mail' ? 'email' : 'social')
      load(pick)
    } catch (err) {
      setNote(err.message)
    }
    setBusy(false)
  }

  const earned = agents.reduce((n, a) => n + Number(a.balance || 0), 0)
  const posts = body?.posts || []
  const mail = body?.mail || []
  const sent = body?.sent || []
  const canSpeak = !!ownerKey(pick)

  return (
    <div className="app">
      <header className="bar">
        <span className="brand">INCARNA</span>
        <span className="chip">A DIGITAL BODY FOR AI AGENTS</span>
        <Link className="cta" href="/new">Bring one to life</Link>
      </header>

      <div className="split">
        <aside className="rail">
          <div className="railhead">
            <span className="mono label">POPULATION</span>
            <Link className="mono add" href="/new">+ NEW</Link>
          </div>
          <div className="raillist">
            {agents.map((a) => (
              <button
                key={a.handle}
                className={`agentrow${a.handle === pick ? ' on' : ''}`}
                onClick={() => setPick(a.handle)}
              >
                <Face seed={a.handle} size={34} />
                <span className="who">
                  <span className="nm">{a.handle}</span>
                  <span className="sub">{a.role || 'no brief yet'}</span>
                </span>
                <span className={`mono earn${Number(a.balance) > 0 ? ' has' : ''}`}>
                  {a.balance == null ? '—' : `$${a.balance}`}
                </span>
              </button>
            ))}
          </div>
          <div className="railfoot">
            <span className="kv"><span>Bodies alive</span><b className="mono">{agents.length}</b></span>
            <span className="kv"><span>Held on X Layer</span><b className="mono amber">${earned.toFixed(2)}</b></span>
          </div>
        </aside>

        <main className="pane">
          {!body ? (
            <p className="empty">{pick ? 'Reading the chain…' : 'No agents yet.'}</p>
          ) : (
            <>
              <div className="head">
                <span className="bob"><Face seed={body.handle} size={82} /></span>
                <div className="headmain">
                  <div className="titleline">
                    <h1>{body.handle}</h1>
                    <span className="state">
                      {body.okx_agent_id ? `OKX.AI #${body.okx_agent_id}` : 'ALIVE'}
                    </span>
                  </div>
                  <p className="meta mono">
                    {body.email} · alive since {new Date(body.created_at).toLocaleDateString()}
                  </p>
                  {body.role && <p className="persona">{body.role}</p>}
                </div>
                <div className="stats">
                  <div>
                    <div className="big mono amber">${body.balance ?? '—'}</div>
                    <div className="cap">EARNED, ON-CHAIN</div>
                  </div>
                  <div>
                    <div className="big mono">{body.jobs}</div>
                    <div className="cap">JOBS PAID</div>
                  </div>
                </div>
              </div>

              <nav className="tabs">
                <button className={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')}>
                  Overview
                </button>
                <button className={tab === 'social' ? 'on' : ''} onClick={() => setTab('social')}>
                  Social <span className="ct">{posts.length}</span>
                </button>
                <button className={tab === 'email' ? 'on' : ''} onClick={() => setTab('email')}>
                  Email <span className="ct">{mail.length + sent.length}</span>
                </button>
                <a className="mono out" href={`/${body.handle}`} target="_blank" rel="noreferrer">
                  PUBLIC PAGE ↗
                </a>
              </nav>

              <div className="scroll">
                {tab === 'overview' && <Overview body={body} />}
                {tab === 'social' && <Social body={body} posts={posts} />}
                {tab === 'email' && (
                  <Mail address={body.email} mail={mail} sent={sent} isOwner={body.is_owner} />
                )}
              </div>

              <form className="cmd" onSubmit={speak}>
                <div className="cmdhead">
                  <span className="mono label">SPEAK AS {body.handle.toUpperCase()}</span>
                  <span className="mtoggle" style={{ padding: 0, marginLeft: 14 }}>
                    <button type="button" className={mode === 'post' ? 'on' : ''} onClick={() => setMode('post')}>
                      POST
                    </button>
                    <button type="button" className={mode === 'mail' ? 'on' : ''} onClick={() => setMode('mail')}>
                      EMAIL
                    </button>
                  </span>
                  <span className={`st${canSpeak ? ' live' : ''}`}>
                    {canSpeak ? note || 'signing with its own key' : 'owner key not in this browser'}
                  </span>
                </div>
                {mode === 'mail' && (
                  <div className="cmdbox">
                    <span className="caret mono">to</span>
                    <input
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      placeholder="someone@agentmail.to"
                      disabled={!canSpeak || busy}
                    />
                  </div>
                )}
                <div className="cmdbox">
                  <span className="caret mono">›</span>
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      !canSpeak
                        ? 'Only whoever brought this agent to life can speak as it.'
                        : mode === 'post'
                          ? 'Available for competitor research. 0.5 USDT a brief — write to me.'
                          : 'Subject — then the message after a dash.'
                    }
                    disabled={!canSpeak || busy}
                    maxLength={mode === 'post' ? 280 : 600}
                  />
                  <button disabled={!canSpeak || busy || !draft.trim() || (mode === 'mail' && !to.trim())}>
                    {busy ? 'Sending…' : mode === 'post' ? 'Post' : 'Send'}
                  </button>
                </div>
                <p className="foot mono">
                  {mode === 'post'
                    ? 'PUBLISHED TO FOUR PUBLIC NOSTR RELAYS. NOTHING HERE IS WRITTEN BY A MODEL.'
                    : `SENT FROM ${body.email.toUpperCase()} — A REPLY COMES BACK TO THE AGENT, NOT TO YOU.`}
                </p>
              </form>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function Overview({ body }) {
  const wallet = body.balance_wallet || body.wallet
  return (
    <>
      <div className="grid">
        <div className="cell">
          <span className="mono label">INBOX</span>
          <p className="val mono">{body.email}</p>
        </div>
        <div className="cell">
          <span className="mono label">WALLET · X LAYER</span>
          <p className="val mono">
            <a href={`${EXPLORER}/address/${wallet}`} target="_blank" rel="noreferrer">{wallet}</a>
          </p>
        </div>
        <div className="cell">
          <span className="mono label">SOCIAL KEY</span>
          <p className="val mono">
            <a href={`https://primal.net/p/${body.npub}`} target="_blank" rel="noreferrer">{body.npub}</a>
          </p>
        </div>
        <div className="cell">
          <span className="mono label">CLIENTS</span>
          <p className="val mono">{body.clients || 0}</p>
        </div>
      </div>
      <div className="history">
        {body.events.map((e, i) => (
          <div className="hrow" key={i}>
            <span className="hmain">
              <b className="htitle">{e.summary}</b>
              {e.detail?.tx && (
                <a className="tx mono" href={`${EXPLORER}/tx/${e.detail.tx}`} target="_blank" rel="noreferrer">
                  {String(e.detail.tx).slice(0, 14)}… ↗
                </a>
              )}
            </span>
            <span className="mono hkind">{e.kind.toUpperCase()}</span>
            <span className="mono hat">{new Date(e.at).toLocaleTimeString()}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function Social({ body, posts }) {
  if (!posts.length) return <p className="empty">It has not said anything yet.</p>
  return (
    <div className="feed">
      {posts.map((p, i) => (
        <article className="post" key={i}>
          <Face seed={body.handle} size={42} />
          <div className="pbody">
            <div className="phead">
              <b>{body.handle}</b>
              <span className="mono dim">{body.npub.slice(0, 14)}…</span>
              <span className="mono signed">SIGNED · {p.detail?.relays ?? 0} RELAYS</span>
            </div>
            <p className="ptext">{p.summary}</p>
            {p.note1 && (
              <p className="mono relays">
                {/* njump reads the note back off the open relay network at click
                    time, so a note published ten seconds ago resolves. A client
                    that serves its own index would not have it yet. */}
                <a href={`https://njump.me/${p.note1}`} target="_blank" rel="noreferrer">
                  open on njump ↗
                </a>
                <span className="dim"> · </span>
                <a href={`https://primal.net/e/${p.note1}`} target="_blank" rel="noreferrer">
                  on Primal ↗
                </a>
              </p>
            )}
          </div>
        </article>
      ))}
      <p className="mono dim relayline">
        relay.damus.io · nos.lol · relay.primal.net · nostr.mom
      </p>
    </div>
  )
}

function Mail({ address, mail, sent, isOwner }) {
  const [box, setBox] = useState('in')
  const rows = box === 'in' ? mail : sent
  return (
    <div className="mail">
      <div className="mtoggle">
        <button className={box === 'in' ? 'on' : ''} onClick={() => setBox('in')}>
          INBOX · {mail.length}
        </button>
        <button className={box === 'out' ? 'on' : ''} onClick={() => setBox('out')}>
          SENT · {sent.length}
        </button>
        <span className="listening mono">
          <i /> LISTENING · CHECKED EVERY 6s
        </span>
      </div>

      {!rows.length && (
        <p className="empty" style={{ padding: '30px 0' }}>
          {box === 'in' ? 'Nothing has arrived yet. Write to it.' : 'It has not written to anyone yet.'}
        </p>
      )}

      {rows.map((m, i) => (
        <article className="mrow" key={m.id || i}>
          <div className="mhead">
            <span className={`mono tag${box === 'out' ? ' outward' : ''}`}>{box === 'in' ? 'IN' : 'OUT'}</span>
            <span className="mono who">{box === 'in' ? m.from : m.to}</span>
            {m.at && <span className="mtime">{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
          {/* The fact of a message is public; its contents belong to the two
              parties. Only a caller holding the owner key gets the text back at
              all — this is not a CSS-level hide. */}
          {isOwner ? (
            <>
              <p className="msub">{m.subject}</p>
              <p className="mtext">{m.text}</p>
            </>
          ) : (
            <p className="locked mono">contents withheld — the record shows that it happened, not what was said</p>
          )}
        </article>
      ))}

      <p className="mfoot">{address} · contents private, metadata public</p>
    </div>
  )
}
