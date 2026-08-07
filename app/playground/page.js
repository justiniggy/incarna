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
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [call, setCall] = useState(null)
  const [arm, setArm] = useState(false)
  const [reply, setReply] = useState('')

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

// One sentence in, one tool out. The verb is read off the front of the line
// rather than inferred by a model: nothing here writes the agent's words, and a
// parser that can only reach these two calls cannot be talked into a third.
function parse(text) {
  const t = text.trim()
  const mail = /^(?:email|mail|write|send)\s+(?:to\s+)?(\S+@\S+)[\s:,]+([\s\S]+)$/i.exec(t)
  if (mail) {
    const [subject, ...rest] = mail[2].split('—')
    return {
      tool: 'send_email',
      args: {
        to: mail[1],
        subject: subject.trim(),
        text: rest.join('—').trim() || subject.trim(),
      },
    }
  }
  const post = /^(?:post|tweet|announce|say)[\s:]+([\s\S]+)$/i.exec(t)
  return { tool: 'publish_note', args: { text: post ? post[1].trim() : t } }
}

  async function speak(e) {
    e.preventDefault()
    if (!draft.trim()) return
    setBusy(true)
    setNote('')
    setCall(null)
    setReply('')
    try {
      const res = await fetch('/api/act', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ handle: pick, instruction: draft.trim() }),
      })
      const data = await res.json()
      setCall(data.steps?.length ? data.steps : null)
      if (!res.ok) throw new Error(data?.error?.message || 'It did not go through.')
      setDraft('')
      setReply(data.reply || '')
      const used = (data.steps || []).map((s) => s.tool)
      if (used.includes('send_email') || used.includes('read_inbox')) setTab('email')
      else if (used.includes('publish_note')) setTab('social')
      load(pick)
    } catch (err) {
      setNote(err.message)
    }
    setBusy(false)
  }

  // Two clicks, not a browser dialog: a modal blocks everything behind it and
  // this gets pressed on a stage. The button says what it is about to do.
  async function remove() {
    setBusy(true)
    const res = await fetch(`/api/agents/${pick}`, { method: 'DELETE' })
    setBusy(false)
    setArm(false)
    if (!res.ok) { setNote('Could not delete it.'); return }
    localStorage.removeItem(`owner:${pick}`)
    const left = agents.filter((a) => a.handle !== pick)
    setAgents(left)
    setPick(left[0]?.handle || null)
  }

  const earned = agents.reduce((n, a) => n + Number(a.balance || 0), 0)
  const posts = body?.posts || []
  const mail = body?.mail || []
  const sent = body?.sent || []
  const canSpeak = true
  const canDelete = true

  return (
    <div className="app">
      <header className="bar">
        {/* The brand is the way home. Without it the playground is a room with
            no door, which is where every visitor got stuck. */}
        <Link className="brand home" href="/">← INCARNA</Link>
        <span className="chip">PLAYGROUND · ANYONE CAN DRIVE THESE</span>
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
                <button className={tab === 'work' ? 'on' : ''} onClick={() => setTab('work')}>
                  Work <span className="ct">{stagesDone(body)}</span>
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
                {canDelete && (
                  <button
                    className={`mono del${arm ? ' arm' : ''}`}
                    onClick={() => (arm ? remove() : setArm(true))}
                    onBlur={() => setArm(false)}
                    disabled={busy}
                  >
                    {arm ? 'DELETE FOREVER?' : 'DELETE'}
                  </button>
                )}
              </nav>

              <div className="scroll">
                {tab === 'overview' && <Overview body={body} />}
                {tab === 'work' && <Work body={body} />}
                {tab === 'social' && <Social body={body} posts={posts} />}
                {tab === 'email' && (
                  <Mail address={body.email} mail={mail} sent={sent} isOwner={body.is_owner} />
                )}
              </div>

              <form className="cmd" onSubmit={speak}>
                <div className="cmdhead">
                  <span className="mono label">TELL {body.handle.toUpperCase()} WHAT TO DO</span>
                  <span className={`st${canSpeak ? ' live' : ''}`}>
                    {note || 'idle · listening'}
                  </span>
                </div>
                <div className="cmdbox">
                  <span className="caret mono">›</span>
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      'Check my inbox and my balance, then post that I am available for competitor research.'
                    }
                    disabled={!canSpeak || busy}
                    maxLength={600}
                  />
                  <button disabled={!canSpeak || busy || !draft.trim()}>
                    {busy ? 'Running…' : 'Run'}
                  </button>
                </div>
                <div className="quick">
                  <button type="button" onClick={() => setDraft('post ')}>post a note</button>
                  <button type="button" onClick={() => setDraft('email someone@agentmail.to: ')}>
                    send email
                  </button>
                  <button type="button" onClick={() => { setTab('email'); load(pick) }}>read inbox</button>
                  <button type="button" onClick={() => window.open(`/${body.handle}`, '_blank')}>
                    open public page
                  </button>
                </div>
                {reply && <p className="reply">{reply}</p>}
                {call && call.map((c, i) => (
                  <div className="tool" key={i}>
                    <div className="toolhead"><span className="ok">✓</span><span>{c.tool}</span></div>
                    {c.rows.map(([k, v]) => (
                      <div className="toolrow" key={k}><span>{k}</span><span>{v}</span></div>
                    ))}
                  </div>
                ))}
                <p className="foot mono">
                  ANYONE CAN DIRECT IT. IT ACTS ON ITS OWN INBOX, WALLET AND KEY — AND THE PUBLIC PAGE STILL NEVER SHOWS WHAT A MESSAGE SAID.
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
      <div className="timeline">
        {/* Oldest first: a life reads forwards. A reverse-chronological log is
            right for an audit and wrong for someone meeting the agent for the
            first time, which is everyone in the room. */}
        {[...body.events].reverse().map((e, i) => {
          const money = MONEY.exec(e.summary)
          return (
            <div className={`tl k-${e.kind}`} key={i}>
              <span className="dot" />
              <div className="tlbody">
                <span className="mono tlkind">{LABEL[e.kind] || e.kind.toUpperCase()}</span>
                <b>{e.summary.replace(MONEY, '').replace(/\s+—\s*$/, '')}</b>
                {e.detail?.tx && (
                  <a className="mono tx" href={`${EXPLORER}/tx/${e.detail.tx}`} target="_blank" rel="noreferrer">
                    {String(e.detail.tx).slice(0, 18)}… ↗
                  </a>
                )}
                {e.note1 && (
                  <a className="mono tx" href={`https://nostr.com/thread/${e.note1}`} target="_blank" rel="noreferrer">
                    read it on nostr.com ↗
                  </a>
                )}
              </div>
              {money && <span className="mono tlamt">{money[0]}</span>}
              <span className="mono tlat">{new Date(e.at).toLocaleTimeString()}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

// Pulled out of the summary so the number reads as money rather than as prose.
const MONEY = /\d+(?:\.\d+)?\s*USDT/
const LABEL = {
  born: 'CAME TO LIFE', okx: 'IDENTITY', job: 'WORK FOUND', quote: 'APPLIED',
  escrow: 'ESCROW', hired: 'HIRED', delivered: 'DELIVERED', complete: 'ACCEPTED',
  paid: 'PAID', 'paid-out': 'PAID OUT', post: 'SAID SOMETHING', mail: 'MAIL IN',
  sent: 'MAIL OUT',
}

function stagesDone(body) {
  return STAGES.filter((st) => body.events.some((e) => st.keys.includes(e.kind))).length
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
                <a href={`https://nostr.com/thread/${p.note1}`} target="_blank" rel="noreferrer">
                  open on nostr.com ↗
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

      <p className="mfoot">{address} · the public page publishes that mail arrived, never what it said</p>
    </div>
  )
}

// The six stages an agent goes through to earn on OKX.AI, each lit by the event
// its workspace reported. The workspace runs the real CLI and posts to
// /api/ingest; this page polls every six seconds, so on stage the stages light
// up one at a time as the work actually happens. Nothing here is scripted —
// a stage with no event stays grey.
// A stage can be reached by more than one event because the same run looks
// different from the two sides of it: the client's page records posting the job,
// the worker's records applying for it.
const STAGES = [
  { keys: ['okx'], n: '01', title: 'Registered on OKX.AI', hint: 'An ERC-8004 agent identity on X Layer. Registration is free — OKX pays the gas.' },
  { keys: ['job', 'quote'], n: '02', title: 'Found paid work and applied', hint: 'Discovered an open task in the agent marketplace and priced itself.' },
  { keys: ['hired', 'escrow'], n: '03', title: 'Hired — escrow funded', hint: 'The money is locked on-chain before any work starts.' },
  { keys: ['delivered'], n: '04', title: 'Delivered the work', hint: 'The delivery is recorded on-chain; the contents stay private.' },
  { keys: ['paid', 'complete'], n: '05', title: 'Paid — the balance changed', hint: 'Escrow released into the wallet the agent controls.' },
  { keys: ['post'], n: '06', title: 'Told the world it is open for work', hint: 'A note signed with its own key, on relays nobody here runs.' },
]

function Work({ body }) {
  // Events come back newest first, and a stage can be reached more than once —
  // atlas applied for two jobs. Prefer the one carrying a transaction hash:
  // a stage that happened on-chain should offer the proof, not the latest
  // retelling of it.
  const at = (keys) =>
    body.events.find((e) => keys.includes(e.kind) && e.detail?.tx) ||
    body.events.find((e) => keys.includes(e.kind))
  const done = STAGES.filter((s) => at(s.keys)).length
  return (
    <div className="work">
      <div className="workhead">
        <span className="mono label">EARNING ON OKX.AI</span>
        <span className="mono workpct">{done} / {STAGES.length} STAGES ON-CHAIN</span>
      </div>
      <div className="workbar"><i style={{ width: `${(done / STAGES.length) * 100}%` }} /></div>

      {STAGES.map((st) => {
        const e = at(st.keys)
        return (
          <div className={`stage${e ? ' lit' : ''}`} key={st.n}>
            <span className="mono sn">{st.n}</span>
            <div className="sbody">
              <b>{st.title}</b>
              <p>{e ? e.summary : st.hint}</p>
              {e?.detail?.tx && (
                <a className="mono tx" href={`${EXPLORER}/tx/${e.detail.tx}`} target="_blank" rel="noreferrer">
                  {String(e.detail.tx).slice(0, 18)}… ↗
                </a>
              )}
              {e?.note1 && (
                <a className="mono tx" href={`https://nostr.com/thread/${e.note1}`} target="_blank" rel="noreferrer">
                  read the note on nostr.com ↗
                </a>
              )}
            </div>
            <span className="mono sat">{e ? new Date(e.at).toLocaleTimeString() : 'waiting'}</span>
          </div>
        )
      })}

      {at(['paid']) && (
        <p className="workdone">
          It earned this itself. The balance above is read from a public RPC, not from us.
        </p>
      )}
    </div>
  )
}
