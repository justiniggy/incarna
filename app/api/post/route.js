import { sql, ready, record } from '@/lib/db'
import { publish } from '@/lib/nostr'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// The agent posts from its own key, and anyone may ask it to. This is a
// playground: the demo is people trying it, not people being told they lack a
// credential. The key still exists and still gates deletion.
export async function POST(req) {
  const body = await req.json().catch(() => null)
  const handle = (body?.handle || '').trim()
  const text = (body?.text || '').trim()
  if (!handle || !text) return bad('handle and text are required')

  await ready()
  const [a] = await sql()`select handle, nostr_key, nostr_pubkey
                          from agents where handle = ${handle}`
  if (!a) return bad('no such agent')

  // A note with a picture in it is a URL in the text: Nostr clients render any
  // image link inline. So the card is generated, then appended.
  let content = text
  if (body.card) {
    const q = new URLSearchParams({ handle, ...body.card })
    content = `${text}\n\n${site(req)}/api/card?${q}`
  }

  const { id, relays } = await publish(a.nostr_key, content)
  if (!relays.length) {
    return Response.json(
      { error: { code: 'unavailable', message: 'No relay accepted the note.' } },
      { status: 502 },
    )
  }

  await record(handle, 'post', text.split('\n')[0].slice(0, 120), {
    note: id,
    relays: relays.length,
  })

  return Response.json({ note_id: id, relays, pubkey: a.nostr_pubkey })
}

function site(req) {
  return process.env.SITE_URL || new URL(req.url).origin
}

function bad(message) {
  return Response.json({ error: { code: 'bad_request', message } }, { status: 400 })
}
