import { expect, test } from 'vitest'
import { addressCode } from './address'

const code = (forwarded: string | undefined, isBehindProxy = true, secret = 's') =>
  addressCode(new Headers(forwarded === undefined ? {} : { 'x-forwarded-for': forwarded }), isBehindProxy, secret)

test('the code does not contain the address, and needs the secret', () => {
  expect(code('203.0.113.7')).not.toContain('203')
  expect(code('203.0.113.7')).not.toBe(code('203.0.113.7', true, 'other'))
})

test('invented addresses before the one from our proxy change nothing', () => {
  expect(code('1.2.3.4, 203.0.113.7')).toBe(code('203.0.113.7'))
  expect(code('203.0.113.8')).not.toBe(code('203.0.113.7'))
})

test('without a proxy, the header is not believed', () => {
  expect(code('203.0.113.7', false)).toBe(code('203.0.113.8', false))
})

test('one IPv6 network counts as one address', () => {
  expect(code('2001:db8:1:2::5')).toBe(code('2001:0DB8:1:2:aaaa:bbbb:cccc:dddd'))
  expect(code('2001:db8::1')).toBe(code('2001:db8:0:0:9::'))
  expect(code('2001:db8:1:3::5')).not.toBe(code('2001:db8:1:2::5'))
  expect(code('::ffff:203.0.113.7')).toBe(code('203.0.113.7'))
})
