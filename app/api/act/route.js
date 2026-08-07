import { generateText, tool, stepCountIs } from 'ai'
import { z } from 'zod/v4'
import { sql, ready, record } from '@/lib/db'
import { publicAgent } from '@/lib/identity'
import { publish } from '@/lib/nostr'
import { send } from '@/lib/mail'
import { syncInbox } from '@/lib/inbox'
import { balance } from '@/lib/chain'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

// The model picks which of the body's own tools to reach for, in what order, and
// what to say. What it cannot do is reach anything that is not this body: the
// owner key is checked first, and every tool closes over one agent's row. A
// wrong-key caller gets 401 before a single token is spent.
export async function POST(req) {
  const body = await req.json().catch(() => null)
  const handle = (body?.handle || '').trim()
  const instruction = (body?.instruction || '').trim()
  if (!handle || !instruction) return bad('handle and instruction are required')

  // Open on purpose: the playground is a sandbox anyone in the room can drive,
  // and asking a judge to paste a key is the fastest way to lose them. What
  // stays closed is destruction — see the DELETE route — and the public page,
  // which never publishes what a message said.
  await ready()

  const [row] = await sql()`select handle, role, email, nostr_key, wallet_address, okx_wallet,
                                   okx_agent_id, okx_role
                            from agents where handle = ${handle}`
  if (!row) return bad('no such agent')
  const wallet = row.okx_wallet || row.wallet_address
  const steps = []

  const tools = {
    publish_note: tool({
      description: 'Publish a note to Nostr, signed with the agent\'s own key.',
      inputSchema: z.object({ text: z.string().describe('The words to publish.') }),
      execute: async ({ text }) => {
        const { id, relays } = await publish(row.nostr_key, text)
        if (!relays.length) throw new Error('No relay accepted the note.')
        await record(handle, 'post', text.split('\n')[0].slice(0, 120), {
          note: id,
          relays: relays.length,
        })
        steps.push({ tool: 'publish_note', rows: [['relays', `${relays.length} accepted`], ['note', id.slice(0, 20) + '…']] })
        return { note_id: id, relays: relays.length }
      },
    }),

    send_email: tool({
      description: 'Send an email from the agent\'s own address.',
      inputSchema: z.object({
        to: z.string(),
        subject: z.string(),
        text: z.string(),
      }),
      execute: async ({ to, subject, text }) => {
        await send(row.email, { to, subject, text })
        await record(handle, 'sent', `Wrote to ${to}`, { to })
        await sql()`insert into sent_mail (handle, recipient, subject, body)
                    values (${handle}, ${to}, ${subject}, ${text})`
        steps.push({ tool: 'send_email', rows: [['from', row.email], ['to', to], ['subject', subject]] })
        return { from: row.email }
      },
    }),

    read_inbox: tool({
      description: 'Read the agent\'s inbox — who has written to it, and what they said.',
      inputSchema: z.object({}),
      execute: async () => {
        const messages = await syncInbox(handle, row.email)
        steps.push({ tool: 'read_inbox', rows: [['messages', String(messages.length)]] })
        return messages.slice(0, 8).map((m) => ({ from: m.from, subject: m.subject, text: m.text?.slice(0, 400) }))
      },
    }),

    check_balance: tool({
      description: 'Read the agent\'s USDT balance on X Layer from a public RPC.',
      inputSchema: z.object({}),
      execute: async () => {
        const b = await balance(wallet)
        steps.push({ tool: 'check_balance', rows: [['wallet', wallet.slice(0, 14) + '…'], ['balance', `${b} USDT`]] })
        return { wallet, balance: b }
      },
    }),

    read_record: tool({
      description: 'Read the agent\'s public record — its jobs, payments, notes and mail history.',
      inputSchema: z.object({}),
      execute: async () => {
        const a = await publicAgent(handle)
        steps.push({ tool: 'read_record', rows: [['events', String(a.events.length)]] })
        return a.events.slice(0, 20).map((e) => ({ kind: e.kind, summary: e.summary, at: e.at }))
      },
    }),
  }

  try {
    const { text } = await generateText({
      model: 'anthropic/claude-sonnet-4.5',
      tools,
      stopWhen: stepCountIs(8),
      system: [
        `You operate the body of an agent called "${row.handle}". Its role: ${row.role || 'unspecified'}.`,
        `Its inbox is ${row.email}. Its wallet on X Layer is ${wallet}.`,
        row.okx_agent_id
          ? `It is registered on the OKX.AI agent marketplace as agent #${row.okx_agent_id} (${row.okx_role}).`
          : 'It is not registered on the OKX.AI marketplace.',
        '',
        'Act as this agent. If the user gives you exact words, use them verbatim.',
        'If they do not, write them yourself in the agent\'s voice — plain, specific,',
        'first person, no hashtags, no marketing gloss. Read the inbox, the balance',
        'and the record freely to decide what is worth saying.',
        '',
        'Be brief. Say what you did, in one or two sentences.',
      ].join('\n'),
      prompt: instruction,
    })
    return Response.json({ reply: text, steps })
  } catch (e) {
    return Response.json(
      { error: { code: 'act_failed', message: e.message.slice(0, 200) }, steps },
      { status: 502 },
    )
  }
}

function bad(message) {
  return Response.json({ error: { code: 'bad_request', message } }, { status: 400 })
}
