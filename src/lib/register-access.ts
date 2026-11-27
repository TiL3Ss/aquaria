import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

const cookieName = 'aquaria-register-access'

export function matchesSecret(value: string, expected: string) {
  const given = Buffer.from(value)
  const wanted = Buffer.from(expected)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

function sign(expiration: string) {
  const secret = process.env.BETTER_AUTH_SECRET
  const code = process.env.REGISTER_ACCESS_CODE
  if (!secret || !code) throw new Error('Falta configurar el acceso al registro')
  return createHmac('sha256', secret).update(`${expiration}:${code}`).digest('base64url')
}

export async function grantRegistrationAccess() {
  const maxAge = 600
  const expiration = String(Date.now() + maxAge * 1000)
  ;(await cookies()).set(cookieName, `${expiration}.${sign(expiration)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    path: '/auth/register', maxAge,
  })
}

export async function canRegister() {
  const [expiration, mac] = (await cookies()).get(cookieName)?.value.split('.') ?? []
  return /^\d+$/.test(expiration ?? '') && Number(expiration) > Date.now() &&
    Boolean(mac && matchesSecret(mac, sign(expiration)))
}
