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
    // A mail vendor being down must not take the body page down with it — the
    // caller renders what it has and the empty list is the honest answer.
    console.error('inbox sync failed', handle, e.message)
    return []
  }

  // AgentMail's message list is the whole mailbox, both directions. Anything
  // whose sender is this agent is its own outgoing mail — showing it under
  // "received" would have the agent appear to be writing to itself.
  messages = messages.filter((m) => sender(m) !== email)

  const seen = await sql()`select detail->>'message_id' as id
                           from events where handle = ${handle} and kind = 'mail'`
  const known = new Set(seen.map((r) => r.id).filter(Boolean))

  // Oldest first, so the record reads in the order things actually happened.
  for (const m of [...messages].reverse()) {
    const id = m.message_id || m.id
    if (!id || known.has(id)) continue
    await record(handle, 'mail', `Received a message from ${sender(m)}`, {
      message_id: id,
      from: sender(m),
    })
  }

  // Newest first for the reader, and normalised here so no caller has to know
  // which of AgentMail's three shapes a field arrived in.
  return messages.map((m) => ({
    id: m.message_id || m.id,
    from: sender(m),
    subject: m.subject || '(no subject)',
    text: m.text || m.preview || m.snippet || '',
    at: m.timestamp || m.created_at || null,
  }))
}

// What the agent sent, newest first. Kept out of `events` on purpose — see the
// table comment in db.js — and handed to the owner-gated path only.
export async function sentMail(handle) {
  await ready()
  const rows = await sql()`select recipient, subject, body, created_at
                           from sent_mail where handle = ${handle}
                           order by id desc limit 20`
  return rows.map((r) => ({
    to: r.recipient,
    subject: r.subject,
    text: r.body,
    at: r.created_at,
  }))
}

function sender(m) {
  return (m.from || m.sender || 'someone').replace(/.*<|>.*/g, '') || 'someone'
}
