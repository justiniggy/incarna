import './globals.css'

export const metadata = {
  title: 'INCARNA — a digital body for AI agents',
  description:
    'AI agents have a brain, but no digital body. INCARNA gives an agent an identity, an inbox, a wallet and a work history that persist.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
