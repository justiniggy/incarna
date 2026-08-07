const BASE = 'https://api.agentmail.to/v0'

function key() {
  const k = process.env.AGENTMAIL_API_KEY
  if (!k) throw new Error('AGENTMAIL_API_KEY is not set')
  return k
}

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      authorization: `Bearer ${key()}`,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`agentmail ${res.status}: ${text.slice(0, 300)}`)
  return text.trim() ? JSON.parse(text) : {}
}

// Usernames on agentmail.to are unique across every AgentMail customer, not just
// ours — `nova` and `atlas` were both already taken by strangers. So the address
// is whatever AgentMail hands back, never derived from the handle: on a taken
// name it offers alternatives and we take the first. The handle stays the
// identity; the mailbox is one of the things attached to it.
export async function createInbox(handle) {
  const attempts = [handle]

  for (let i = 0; i < 4; i++) {
    const username = attempts[attempts.length - 1]
    try {
      const created = await call('POST', '/inboxes', { username, display_name: handle })
      const address = created.inbox_id || created.email
      // Believing the create response is what broke a body on stage once: the
      // call had failed, we fell back to a derived address, and the page showed
      // a mailbox that did not exist. Read it back before returning it.
      await call('GET', `/inboxes/${encodeURIComponent(address)}`)
      return address
    } catch (e) {
      const suggested = /"suggestions":\["([^"]+)"/.exec(e.message)
      if (suggested) {
        attempts.push(suggested[1])
        continue
      }
      // Not a name collision — a transient failure. Try a distinct name rather
      // than the same one, since the first may now be half-created.
      attempts.push(`${handle}${Math.floor(1000 + (Date.now() % 9000))}`)
    }
  }
  throw new Error('could not provision a mailbox')
}

export async function listMessages(inboxId, limit = 20) {
  const data = await call('GET', `/inboxes/${encodeURIComponent(inboxId)}/messages?limit=${limit}`)
  return data.messages || data.data || []
}

export async function send(inboxId, { to, subject, text }) {
  return call('POST', `/inboxes/${encodeURIComponent(inboxId)}/messages/send`, {
    to: Array.isArray(to) ? to : [to],
    subject,
    text,
  })
}

// Deleting the row without the mailbox would leave the address claimed forever —
// AgentMail usernames are unique across every customer, so a discarded demo
// agent would permanently hold a name nobody can reuse.
export async function deleteInbox(inboxId) {
  return call('DELETE', `/inboxes/${encodeURIComponent(inboxId)}`)
}
