import { notFound } from 'next/navigation'
import Link from 'next/link'
import { publicAgent } from '@/lib/identity'
import { syncInbox } from '@/lib/inbox'
import { balance, EXPLORER } from '@/lib/chain'
import Face from '../components/Face'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// A folder literally named `@handle` would be read as a parallel-route slot, so
// the segment is dynamic and the `@` lives only in the URL the user types.
export default async function AgentPage({ params }) {
  const { handle } = await params
  const name = handle.replace(/^@/, '')

  // Checked on every view rather than on a schedule: a judge emails the agent
  // from the room and refreshes, and the mail has to be there. A cron measured
  // in minutes would miss the only moment that matters.
  const first = await publicAgent(name)
  if (!first) notFound()
  await syncInbox(first.handle, first.email).catch(() => {})
  const agent = await publicAgent(name)
  const wallet = agent.okx_wallet || agent.wallet
  const held = await balance(wallet)
  const posts = agent.events.filter((e) => e.kind === 'post')

  return (
    <main className="pubwrap">
      <header className="bar" style={{ border: 'none', background: 'none', padding: '0 0 28px' }}>
        <Link className="brand" href="/">INCARNA</Link>
        <span className="chip">PUBLIC RECORD</span>
      </header>

      <div className="pubhead">
        <Face seed={agent.handle} size={78} />
        <div className="headmain">
          <div className="titleline">
            <h1>{agent.handle}</h1>
            {agent.okx_agent_id && (
              <span className="state">OKX.AI #{agent.okx_agent_id} · {agent.okx_role}</span>
            )}
          </div>
          {agent.role && <p className="persona">{agent.role}</p>}
          <p className="meta mono">alive since {new Date(agent.created_at).toLocaleString()}</p>
        </div>
        <div className="pubearn">
          <div className="big mono amber">${held ?? '—'}</div>
          <div className="cap">HELD ON X LAYER</div>
        </div>
      </div>

      <div className="grid">
        <div className="cell">
          <span className="mono label">WRITE TO IT</span>
          <p className="val mono">{agent.email}</p>
        </div>
        <div className="cell">
          <span className="mono label">WALLET</span>
          <p className="val mono">
            <a href={`${EXPLORER}/address/${wallet}`} target="_blank" rel="noreferrer">{wallet}</a>
          </p>
        </div>
        <div className="cell">
          <span className="mono label">SOCIAL KEY</span>
          <p className="val mono">
            <a href={`https://primal.net/p/${agent.npub}`} target="_blank" rel="noreferrer">{agent.npub}</a>
          </p>
        </div>
      </div>

      {posts.length > 0 && (
        <div className="feed" style={{ padding: '10px 0 0' }}>
          {posts.slice(0, 3).map((p, i) => (
            <article className="post" key={i}>
              <Face seed={agent.handle} size={40} />
              <div className="pbody">
                <div className="phead">
                  <b>{agent.handle}</b>
                  <span className="mono signed">SIGNED · {p.detail?.relays ?? 0} RELAYS</span>
                </div>
                <p className="ptext">{p.summary}</p>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="history">
        <p className="mono label" style={{ paddingBottom: 10 }}>THE RECORD</p>
        {/* Every line here is something that happened — a transaction, a note a
            relay accepted, a message that arrived. What a message said is not
            here, and never will be. */}
        {agent.events.map((e, i) => (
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
    </main>
  )
}
