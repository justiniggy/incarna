import { sql, ready } from '@/lib/db'
import { deleteInbox } from '@/lib/mail'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Open, like the rest of the playground: anyone can clear out an agent they
// made or a test that is cluttering the rail. The UI arms the button twice
// rather than once, which is the only guard a shared sandbox actually needs —
// a key nobody has is a lock on the wrong door.
export async function DELETE(req, { params }) {
  const { handle } = await params
  const name = handle.replace(/^@/, '')

  await ready()
  const [a] = await sql()`select email from agents where handle = ${name}`
  if (!a) {
    return Response.json(
      { error: { code: 'not_found', message: 'No such agent.' } },
      { status: 404 },
    )
  }

  // Best effort: the mailbox lives at a vendor and its loss must not block the
  // row going away, or a failed cleanup would leave a body nobody can delete.
  if (a?.email) await deleteInbox(a.email).catch(() => {})

  // events and sent_mail cascade on the foreign key.
  await sql()`delete from agents where handle = ${name}`
  return Response.json({ ok: true, handle: name })
}
