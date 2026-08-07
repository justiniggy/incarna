import { createAgent } from '@/lib/identity'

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
