import { sql, ready } from '@/lib/db'
import { setProfile } from '@/lib/nostr'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Republish every agent's kind-0 profile. A profile only exists on the relays
// that happened to accept it at birth; a client reading a relay that missed it
// shows the bare hex pubkey, which makes the agent look like a script rather
// than somebody. Gated by the ingest token — it writes to public identities.
export async function POST(req) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!process.env.INGEST_TOKEN || token !== process.env.INGEST_TOKEN) {
    return Response.json({ error: { code: 'unauthorized', message: 'Bad token.' } }, { status: 401 })
  }

  await ready()
  const rows = await sql()`select handle, role, nostr_key from agents`
  const site = process.env.SITE_URL || new URL(req.url).origin

  const profiles = []
  for (const a of rows) {
    try {
      const { relays } = await setProfile(a.nostr_key, { handle: a.handle, role: a.role, site })
      profiles.push({ handle: a.handle, relays: relays.length })
    } catch (e) {
      profiles.push({ handle: a.handle, error: e.message.slice(0, 80) })
    }
  }
  return Response.json({ ok: true, profiles })
}
