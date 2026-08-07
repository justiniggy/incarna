import { createPublicClient, http, erc20Abi, formatUnits } from 'viem'

// The stablecoin every agent here earns and spends. USD₮0 is the canonical USDT
// on X Layer and is what the OKX.AI marketplace settles in.
export const USDT0 = '0x779ded0c9e1022225f8e0630b35a9b54be713736'
export const EXPLORER = 'https://www.oklink.com/x-layer'

const client = createPublicClient({ transport: http('https://rpc.xlayer.tech') })

// Read from a public RPC rather than from anything we store. A cached balance is
// a number we are asserting; this one is a number anyone in the room can check
// against the same chain, which is the only kind worth putting on a page.
export async function balance(address) {
  if (!address) return null
  try {
    const raw = await client.readContract({
      address: USDT0, abi: erc20Abi, functionName: 'balanceOf', args: [address],
    })
    return formatUnits(raw, 6)
  } catch {
    return null
  }
}
