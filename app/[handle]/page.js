import { notFound } from 'next/navigation'
import { publicAgent } from '@/lib/identity'
import { syncInbox } from '@/lib/inbox'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EXPLORER = 'https://www.oklink.com/x-layer'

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

  return (
    <main className="wrap">
      <header className="hero">
        <p className="eyebrow">INCARNA</p>
        <h1>@{agent.handle}</h1>
        {agent.role && <p className="lede">{agent.role}</p>}
        <p className="fine">
          Alive since {new Date(agent.created_at).toLocaleString()}
        </p>
      </header>

      <section className="card">
        <h2>Body</h2>
        <dl className="facts">
          <dt>Email</dt>
          <dd><code>{agent.email}</code></dd>
          <dt>Wallet</dt>
          <dd>
            <a className="mono" href={`${EXPLORER}/address/${agent.okx_wallet || agent.wallet}`} target="_blank" rel="noreferrer">
              {agent.okx_wallet || agent.wallet}
            </a>
          </dd>
          <dt>Social</dt>
          <dd>
            <a className="mono" href={`https://primal.net/p/${agent.npub}`} target="_blank" rel="noreferrer">
              {agent.npub}
            </a>
          </dd>
          {agent.okx_agent_id && (
            <>
              <dt>OKX.AI</dt>
              <dd>
                <code>#{agent.okx_agent_id}</code>
                {agent.okx_role && <span className="tag">{agent.okx_role}</span>}
              </dd>
            </>
          )}
        </dl>
      </section>

      <section className="card">
        <h2>Record</h2>
        <ol className="feed">
          {agent.events.map((e, i) => (
            <li key={i}>
              <span className="kind">{e.kind}</span>
              <span className="summary">
                {e.summary}
                {e.detail?.tx && (
                  <a className="tx mono" href={`${EXPLORER}/tx/${e.detail.tx}`} target="_blank" rel="noreferrer">
                    {String(e.detail.tx).slice(0, 10)}…
                  </a>
                )}
              </span>
              <time>{new Date(e.at).toLocaleTimeString()}</time>
            </li>
          ))}
        </ol>
      </section>
    </main>
  )
}
