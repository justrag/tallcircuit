import { createHmac } from 'node:crypto'

/** One household or server usually has a whole /64 of IPv6 addresses, so they count as one. */
const networkOf = (address: string): string => {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1]
  if (mapped) return mapped
  if (!address.includes(':')) return address
  const [start = '', end] = address.toLowerCase().split('::')
  const [left, right] = [start, end ?? ''].map((part) => part.split(':').filter(Boolean)) as [string[], string[]]
  const missing = end === undefined ? 0 : Math.max(0, 8 - left.length - right.length)
  return [...left, ...Array.from({ length: missing }, () => '0'), ...right].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')
}

/**
 * A code for where a request came from, which cannot be turned back into the address without the secret.
 * Only the last forwarded address was added by our own proxy. Anyone can invent the ones before it.
 */
export const addressCode = (headers: Headers, isBehindProxy: boolean, secret: string): string => {
  const last = isBehindProxy ? headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() : undefined
  // Without an address, requests share one limit rather than having none.
  return createHmac('sha256', secret).update(`address:${last ? networkOf(last) : 'unknown'}`).digest('base64url')
}
