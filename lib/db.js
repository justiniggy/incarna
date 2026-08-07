import { neon } from '@neondatabase/serverless'

// Lazy, because Next evaluates module top level at build time and DATABASE_URL
// is not present in the build container on a first deploy.
let _sql = null
export function sql() {
  if (!_sql) _sql = neon(process.env.DATABASE_URL)
  return _sql
}

// One idempotent call rather than a migration tool. There is one deploy tonight
// and the cost of a missing table at 9pm is the whole demo.
let _ready = null
export function ready() {
  if (_ready) return _ready
  const q = sql()
  _ready = (async () => {
    await q`create table if not exists agents (
      handle          text primary key,
      role            text not null,
      persona         text,
      wallet_address  text not null,
      wallet_key      text not null,
      nostr_pubkey    text not null,
      nostr_key       text not null,
      email           text,
      owner_key       text not null,
      created_at      timestamptz not null default now()
    )`
    await q`create table if not exists events (
      id         bigserial primary key,
      handle     text not null references agents(handle) on delete cascade,
      kind       text not null,
      summary    text not null,
      detail     jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    )`
    await q`create index if not exists events_handle_idx on events (handle, id desc)`
    // The OKX.AI identity is the body's licence to earn: an ERC-8004 agent on
    // X Layer. It is nullable because a body is complete without one — it still
    // has an inbox, a wallet and a page — and binding can fail on its own.
    await q`alter table agents add column if not exists okx_agent_id text`
    await q`alter table agents add column if not exists okx_role text`
    // The wallet that actually receives the money is the agent's OKX Agentic
    // Wallet, not the key we minted — so the page shows the one you can watch.
    await q`alter table agents add column if not exists okx_wallet text`
    // Outgoing mail lives in its own table rather than in `events.detail`,
    // because the public projection hands `detail` back whole. A subject line
    // dropped in there would be published the moment anyone loaded the page.
    await q`create table if not exists sent_mail (
      id         bigserial primary key,
      handle     text not null references agents(handle) on delete cascade,
      recipient  text not null,
      subject    text not null,
      body       text not null,
      created_at timestamptz not null default now()
    )`
    await q`create index if not exists sent_mail_handle_idx on sent_mail (handle, id desc)`
    return true
  })()
  return _ready
}

export async function record(handle, kind, summary, detail = {}) {
  await ready()
  await sql()`insert into events (handle, kind, summary, detail)
              values (${handle}, ${kind}, ${summary}, ${JSON.stringify(detail)}::jsonb)`
}
