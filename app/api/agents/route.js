import { createAgent, listAgents } from '@/lib/identity'
import { balance } from '@/lib/chain'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req) {
  let body
  try {
    body = await req.json()
  } catch {
    return err('bad_request', 'Body must be JSON.')
  }

  const name = (body?.name || '').trim()
  const role = (body?.role || '').trim()
  if (!name) return err('bad_request', 'An agent needs a name.')

  try {
    const { handle, ownerKey } = await createAgent({ name, role })
    // The owner key is returned exactly once, here. It never appears on the
    // public page and we have no way to show it again.
    return Response.json({ handle, owner_key: ownerKey }, { status: 201 })
  } catch (e) {
    console.error('create failed', e)
    return err('internal', 'Could not bring the agent to life.')
  }
}

function err(code, message) {
  const status = code === 'bad_request' ? 400 : 500
  return Response.json({ error: { code, message } }, { status })
}

export async function GET() {
  const agents = await listAgents()
  // Balances in parallel: the rail is the first thing rendered and a serial read
  // per agent is the difference between instant and visibly slow.
  const bals = await Promise.all(agents.map((a) => balance(a.wallet)))
  return Response.json({ agents: agents.map((a, i) => ({ ...a, balance: bals[i] })) })
}
