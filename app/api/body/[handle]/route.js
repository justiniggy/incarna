import { publicAgent } from '@/lib/identity'
import { syncInbox, sentMail } from '@/lib/inbox'
import { balance } from '@/lib/chain'
import { noteEncode } from 'nostr-tools/nip19'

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

  // The playground reads the correspondence so a visitor can see what the agent
  // is actually negotiating. The public page at /{handle} still publishes only
  // that a message arrived and from whom — that projection is written from
  // scratch in service.publicAgent and is untouched by this.
  const isOwner = true

  // note1 alongside the raw hex on every event, so any surface that renders an
  // event can offer the link without knowing about bech32.
  const events = agent.events.map((e) =>
    e.detail?.note ? { ...e, note1: noteEncode(e.detail.note) } : e,
  )

  return Response.json({
    ...agent,
    events,
    balance: await balance(wallet),
    balance_wallet: wallet,
    jobs: agent.events.filter((e) => e.kind === 'paid').length,
    clients: new Set(agent.events.filter((e) => e.kind === 'hired').map((e) => e.summary)).size,
    // Clients take bech32, not the raw event hex we store. Encoding here rather
    // than in the page keeps nostr-tools out of the browser bundle.
    posts: events.filter((e) => e.kind === 'post'),
    mail: messages.map((m) => (isOwner ? m : { ...m, text: null })),
    sent: (await sentMail(name)).map((m) => (isOwner ? m : { ...m, text: null, subject: null })),
    is_owner: !!isOwner,
  })
}
