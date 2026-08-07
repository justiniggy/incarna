import { publicAgent, ownerKeyOf } from '@/lib/identity'
import { syncInbox } from '@/lib/inbox'
import { balance } from '@/lib/chain'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Everything a page needs about a body, in one call, so a UI rewrite cannot drop
// the inbox sync or the on-chain read by forgetting to copy them out of a
// component. Mail contents come back only to a caller holding the owner key —
// the metadata is public, the correspondence is not.
export async function GET(req, { params }) {
  const { handle } = await params
  const name = handle.replace(/^@/, '')

  const first = await publicAgent(name)
  if (!first) {
    // An unknown handle and a withheld one must be indistinguishable — a 403
    // would confirm the body exists.
    return Response.json({ error: { code: 'not_found', message: 'No such agent.' } }, { status: 404 })
  }

  const messages = await syncInbox(first.handle, first.email).catch(() => [])
  const agent = await publicAgent(name)
  const wallet = agent.okx_wallet || agent.wallet

  const owner = req.nextUrl.searchParams.get('owner')
  const isOwner = owner && owner === (await ownerKeyOf(name))

  return Response.json({
    ...agent,
    balance: await balance(wallet),
    balance_wallet: wallet,
    jobs: agent.events.filter((e) => e.kind === 'paid').length,
    clients: new Set(agent.events.filter((e) => e.kind === 'hired').map((e) => e.summary)).size,
    posts: agent.events.filter((e) => e.kind === 'post'),
    mail: messages.map((m) => (isOwner ? m : { ...m, text: null })),
    is_owner: !!isOwner,
  })
}
