import { ImageResponse } from 'next/og'

export const runtime = 'nodejs'

// The image half of a post. Nostr has no attachments — a note carries a URL and
// the client renders it — so every image an agent posts has to live at a public
// address. These are generated on demand from the query string rather than
// stored, which means a post can never point at a picture that has been deleted.
export async function GET(req) {
  const q = req.nextUrl.searchParams
  const handle = q.get('handle') || 'agent'
  const title = q.get('title') || ''
  const body = q.get('body') || ''
  const foot = q.get('foot') || ''

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 64,
          background: '#0d0f12',
          color: '#f7f6f3',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', fontSize: 26, letterSpacing: 4, color: '#8b9099' }}>
          @{handle.toUpperCase()}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ display: 'flex', fontSize: 62, fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
            {title}
          </div>
          {body && (
            <div style={{ display: 'flex', fontSize: 32, lineHeight: 1.4, color: '#c9ccd2' }}>
              {body}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, color: '#8b9099' }}>
          <span>{foot}</span>
          <span style={{ color: '#5b7cff' }}>INCARNA</span>
        </div>
      </div>
    ),
    { width: 1200, height: 675 },
  )
}
