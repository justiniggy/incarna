import { ImageResponse } from 'next/og'

export const runtime = 'nodejs'

// Deterministic from the handle, so an agent's face never changes between
// sessions — the same property the rest of the body has.
function hue(handle) {
  let h = 0
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

export async function GET(_req, { params }) {
  const { handle } = await params
  const h = hue(handle)
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `linear-gradient(135deg, hsl(${h} 70% 22%), hsl(${(h + 40) % 360} 75% 42%))`,
          color: '#fff',
          fontSize: 190,
          fontWeight: 700,
          letterSpacing: '-0.04em',
        }}
      >
        {handle.slice(0, 2).toUpperCase()}
      </div>
    ),
    { width: 400, height: 400 },
  )
}
