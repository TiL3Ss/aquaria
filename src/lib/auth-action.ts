import { parseSetCookieHeader, toCookieOptions } from 'better-auth/cookies'
import { cookies, headers } from 'next/headers'
import { getAuth } from '@/lib/auth'

export async function runAuthAction(path: 'sign-in/username' | 'sign-out' | 'sign-up/email' | 'request-password-reset' | 'reset-password', body: Record<string, string>) {
  const base = process.env.BETTER_AUTH_URL
  if (!base) throw new Error('Falta BETTER_AUTH_URL')
  const requestHeaders = new Headers(await headers())
  requestHeaders.delete('content-length')
  requestHeaders.set('content-type', 'application/json')
  const request = new Request(new URL('/api/auth/' + path, base), {
    method: 'POST',
    headers: requestHeaders,
    body: JSON.stringify(body),
  })
  const response = await getAuth().handler(request)
  const cookieStore = await cookies()
  for (const [name, attributes] of parseSetCookieHeader(response.headers.get('set-cookie') ?? '')) {
    cookieStore.set(name, attributes.value, toCookieOptions(attributes))
  }
  return response
}
