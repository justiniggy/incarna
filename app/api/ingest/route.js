import { sql, ready, record } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// The OKX.AI work happens in the agent's own workspace, where the onchainos CLI
// and its wallet live — not on this server. So the workspace reports what it did
// here, and the body's public page is the record. The token exists because this
// endpoint writes to a page anyone can read: without it, a stranger could put
// words in an agent's mouth.
export async function POST(req) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!process.env.INGEST_TOKEN || token !== process.env.INGEST_TOKEN) {
    return Response.json(
      { error: { code: 'unauthorized', message: 'Bad or missing token.' } },
      { status: 401 },
    )
  }

  const body = await req.json().catch(() => null)
  const handle = (body?.handle || '').trim()
  if (!handle) return bad('handle is required')

  await ready()
  const [agent] = await sql()`select handle from agents where handle = ${handle}`
  if (!agent) return bad('no such agent')

  if (body.okx_agent_id) {
    await sql()`update agents
                set okx_agent_id = ${String(body.okx_agent_id)},
                    okx_role = ${body.okx_role || null},
                    okx_wallet = coalesce(${body.okx_wallet || null}, okx_wallet)
                where handle = ${handle}`
    await record(handle, 'okx', `Registered on OKX.AI as agent #${body.okx_agent_id}`, {
      okx_agent_id: String(body.okx_agent_id),
      role: body.okx_role || null,
      tx: body.tx || null,
    })
  }

  if (body.kind && body.summary) {
    await record(handle, String(body.kind), String(body.summary), body.detail || {})
  }

  return Response.json({ ok: true })
}

function bad(message) {
  return Response.json({ error: { code: 'bad_request', message } }, { status: 400 })
}
