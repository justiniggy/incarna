// The face from the design: a rounded block with two eyes that blink. Every
// dimension is derived from the handle, so an agent's face is as fixed as the
// rest of its body — you recognise it across sessions without reading the name.
export default function Face({ seed = 'agent', size = 40 }) {
  let n = 0
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) % 9973
  const ew = 7 + (n % 5)
  const eh = 14 + (n % 9)
  const ey = 28 + (n % 6)
  const lx = 30 + (n % 5)
  const rate = `${4.2 + (n % 22) / 10}s`
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flex: 'none' }}>
      <rect x="16" y="14" width="68" height="58" rx="22" fill="#12171D" />
      <g style={{ animation: `blink ${rate} steps(1,end) infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}>
        <rect x={lx} y={ey} width={ew} height={eh} rx={ew / 2} fill="#F4F2EE" />
        <rect x={100 - lx - ew} y={ey} width={ew} height={eh} rx={ew / 2} fill="#F4F2EE" />
      </g>
    </svg>
  )
}
