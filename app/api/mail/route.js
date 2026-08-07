import { sql, ready, record } from '@/lib/db'
import { send } from '@/lib/mail'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// The agent writes from its own address, so a reply comes back to the agent's
// inbox rather than to whoever asked it to write. That is the whole point of it
// having one.
export async function POST(req) {
  const body = await req.json().catch(() => null)
  const handle = (body?.handle || '').trim()
  const to = (body?.to || '').trim()
  const subject = (body?.subject || '').trim()
  const text = (body?.text || '').trim()
  if (!handle || !to || !text) return bad('handle, to and text are required')

  await ready()
  const [a] = await sql()`select handle, email, owner_key from agents where handle = ${handle}`
  if (!a) return bad('no such agent')
  if (body.owner_key !== a.owner_key) {
    return Response.json(
      { error: { code: 'unauthorized', message: 'Wrong owner key.' } },
      { status: 401 },
    )
  }

  try {
    await send(a.email, { to, subject: subject || '(no subject)', text })
  } catch (e) {
    return Response.json(
      { error: { code: 'mail_failed', message: e.message.slice(0, 160) } },
      { status: 502 },
    )
  }

  // The public record gets who it wrote to, never what it said — same rule as
  // the inbox. The words go to a table only the owner key can reach.
  await record(handle, 'sent', `Wrote to ${to}`, { to })
  await sql()`insert into sent_mail (handle, recipient, subject, body)
              values (${handle}, ${to}, ${subject || '(no subject)'}, ${text})`
  return Response.json({ ok: true, from: a.email })
}

function bad(message) {
  return Response.json({ error: { code: 'bad_request', message } }, { status: 400 })
}
