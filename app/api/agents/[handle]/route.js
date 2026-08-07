import { sql, ready } from '@/lib/db'
import { ownerKeyOf } from '@/lib/identity'
import { deleteInbox } from '@/lib/mail'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Only whoever brought the body to life can end it. The owner key is the same
// one that lets the agent speak, and it exists in exactly one browser — there is
// no admin path here, deliberately: an admin delete is an admin oracle.
export async function DELETE(req, { params }) {
  const { handle } = await params
  const name = handle.replace(/^@/, '')

  await ready()
  const key = await ownerKeyOf(name)
  const given = req.nextUrl.searchParams.get('owner')
  if (!key || given !== key) {
    // An unknown handle and a wrong key answer identically. Anything else turns
    // this into a way to ask whether a handle exists.
    return Response.json(
      { error: { code: 'not_found', message: 'No such agent, or wrong owner key.' } },
      { status: 404 },
    )
  }

  // Best effort: the mailbox lives at a vendor and its loss must not block the
  // row going away, or a failed cleanup would leave a body nobody can delete.
  const [a] = await sql()`select email from agents where handle = ${name}`
  if (a?.email) await deleteInbox(a.email).catch(() => {})

  // events and sent_mail cascade on the foreign key.
  await sql()`delete from agents where handle = ${name}`
  return Response.json({ ok: true, handle: name })
}
