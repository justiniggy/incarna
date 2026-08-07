import { randomBytes } from 'node:crypto'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { privateKeyToAccount } from 'viem/accounts'
import { sql, ready, record } from './db.js'
import { createInbox } from './mail.js'
import { setProfile } from './nostr.js'
import { npubEncode } from 'nostr-tools/nip19'

export const MAIL_DOMAIN = 'agentmail.to'

export function slug(name) {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24)
}

// A body is one person: one handle, one wallet, one social key, one inbox. They
// are minted together and never separately, so a half-provisioned agent cannot
// exist and be hired.
export async function createAgent({ name, role }) {
  await ready()

  const base = slug(name) || 'agent'
  let handle = base
  for (let n = 2; ; n++) {
    const [taken] = await sql()`select 1 from agents where handle = ${handle}`
    if (!taken) break
    handle = `${base}${n}`
  }

  const walletKey = `0x${randomBytes(32).toString('hex')}`
  const wallet = privateKeyToAccount(walletKey).address

  // nostr-tools deals in bytes; we store hex so the row stays inspectable.
  const nostrBytes = generateSecretKey()
  const nostrKey = Buffer.from(nostrBytes).toString('hex')
  const nostrPub = getPublicKey(nostrBytes)

  const ownerKey = randomBytes(24).toString('base64url')

  // A real inbox, provisioned at birth. If AgentMail is down we still hand back
  // the address it will hold — the body is not worth blocking on a mail vendor,
  // and the address is derived from the handle, so it cannot drift.
  let email = `${handle}@${MAIL_DOMAIN}`
  let inboxLive = false
  try {
    email = await createInbox(handle)
    inboxLive = true
  } catch (e) {
    console.error('inbox provisioning failed', e.message)
  }

  await sql()`insert into agents
    (handle, role, wallet_address, wallet_key, nostr_pubkey, nostr_key, email, owner_key)
    values (${handle}, ${role || ''}, ${wallet}, ${walletKey},
            ${nostrPub}, ${nostrKey}, ${email}, ${ownerKey})`

  // Give the account a face before anyone can look at it.
  try {
    await setProfile(nostrKey, {
      handle,
      role,
      site: process.env.SITE_URL || 'https://incarna-agents.vercel.app',
    })
  } catch (e) {
    console.error('nostr profile failed', e.message)
  }

  await record(handle, 'born', 'Agent came to life', {
    wallet, nostr: nostrPub, email, inbox_live: inboxLive,
  })

  return { handle, ownerKey }
}

// Written out field by field on purpose. A projection that starts from the row
// and deletes secrets leaks whatever secret gets added to the row next, and a
// green deploy would say nothing about it.
export async function publicAgent(handle) {
  await ready()
  const [a] = await sql()`select * from agents where handle = ${handle}`
  if (!a) return null
  const events = await sql()`select kind, summary, detail, created_at
                             from events where handle = ${handle}
                             order by id desc limit 50`
  return {
    handle: a.handle,
    role: a.role,
    persona: a.persona,
    email: a.email,
    wallet: a.wallet_address,
    nostr: a.nostr_pubkey,
    npub: npubEncode(a.nostr_pubkey),
    okx_agent_id: a.okx_agent_id,
    okx_wallet: a.okx_wallet,
    okx_role: a.okx_role,
    created_at: a.created_at,
    events: events.map((e) => ({
      kind: e.kind,
      summary: e.summary,
      detail: e.detail,
      at: e.created_at,
    })),
  }
}

export async function ownerKeyOf(handle) {
  await ready()
  const [a] = await sql()`select owner_key from agents where handle = ${handle}`
  return a?.owner_key || null
}

// The left rail: everyone, cheapest possible shape. No secrets — the rail shows
// who exists, the detail view shows what they have.
export async function listAgents() {
  await ready()
  const rows = await sql()`select a.handle, a.role, a.okx_agent_id, a.okx_role,
                                  a.okx_wallet, a.wallet_address, a.created_at,
                                  (select count(*) from events e
                                    where e.handle = a.handle and e.kind = 'paid') as paid
                           from agents a order by a.created_at`
  return rows.map((r) => ({
    handle: r.handle,
    role: r.role,
    okx_agent_id: r.okx_agent_id,
    okx_role: r.okx_role,
    wallet: r.okx_wallet || r.wallet_address,
    created_at: r.created_at,
    jobs: Number(r.paid),
  }))
}
