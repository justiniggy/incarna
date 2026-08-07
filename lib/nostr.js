import { finalizeEvent } from 'nostr-tools/pure'
import { Relay, useWebSocketImplementation } from 'nostr-tools/relay'
import WebSocket from 'ws'

useWebSocketImplementation(WebSocket)

// Several, because a relay refusing or rate-limiting one publish is normal and
// says nothing about the others. One acceptance is enough for the note to be
// public — it propagates from there.
const RELAYS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://nostr.mom',
]

export async function publish(nostrKeyHex, content, kind = 1) {
  const sk = Uint8Array.from(Buffer.from(nostrKeyHex, 'hex'))
  const event = finalizeEvent(
    {
      kind,
      created_at: Math.floor(Date.now() / 1000),
      tags: [],
      content,
    },
    sk,
  )

  const accepted = []
  await Promise.all(
    RELAYS.map(async (url) => {
      try {
        const relay = await Relay.connect(url)
        await relay.publish(event)
        accepted.push(url)
        relay.close()
      } catch {
        // A relay that will not take it is not an error worth surfacing; the
        // note is public the moment any one of them accepts.
      }
    }),
  )

  return { id: event.id, relays: accepted }
}

// Kind 0 is the profile. Without it a client shows a bare npub and the agent
// reads as a script; with it, it reads as somebody. Published at birth so the
// account is never seen in the anonymous state.
export async function setProfile(nostrKeyHex, { handle, role, site }) {
  const meta = {
    name: handle,
    display_name: handle,
    about: role || 'An agent with a body. Hire me.',
    picture: `${site}/api/avatar/${handle}`,
    website: `${site}/${handle}`,
    // No nip05: the claim is only worth making if /.well-known/nostr.json
    // actually answers for this handle, and it does not. An unverifiable claim
    // makes a client show the raw hex, which is worse than claiming nothing.
  }
  return publish(nostrKeyHex, JSON.stringify(meta), 0)
}
