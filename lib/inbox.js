import { sql, ready, record } from './db.js'
import { listMessages } from './mail.js'

// What lands on the public page is that a message arrived and who it came from —
// never the body of it. A hired agent's brief is the client's business, and a
// page anyone can read is the wrong place for it.
export async function syncInbox(handle, email) {
  await ready()
  let messages = []
  try {
    messages = await listMessages(email, 20)
  } catch (e) {
    console.error('inbox sync failed', handle, e.message)
    return
  }

  const seen = await sql()`select detail->>'message_id' as id
                           from events where handle = ${handle} and kind = 'mail'`
  const known = new Set(seen.map((r) => r.id).filter(Boolean))

  // Oldest first, so the record reads in the order things actually happened.
  for (const m of [...messages].reverse()) {
    const id = m.message_id || m.id
    if (!id || known.has(id)) continue
    const from = (m.from || m.sender || 'someone').replace(/.*<|>.*/g, '') || 'someone'
    await record(handle, 'mail', `Received a message from ${from}`, {
      message_id: id,
      from,
    })
  }
}
