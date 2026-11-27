import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { nextCookies } from 'better-auth/next-js'
import { username } from 'better-auth/plugins'
import { compare } from 'bcryptjs'
import { getDb } from '@/db'
import * as schema from '../../turso-fase1/src/db/auth-schema'

async function sendEmail(to: string, subject: string, message: string, url: string) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.AUTH_EMAIL_FROM
  if (!apiKey || !from) throw new Error('Falta configurar el remitente de Aquaria')

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, text: `${message}\n\n${url}` }),
  })
  if (!response.ok) throw new Error(`No se pudo enviar el correo de Aquaria (${response.status})`)
}

function configureAuth() {
  const secret = process.env.BETTER_AUTH_SECRET
  const baseURL = process.env.BETTER_AUTH_URL
  if (!secret || secret.length < 32) throw new Error('Configura BETTER_AUTH_SECRET con al menos 32 caracteres')
  if (!baseURL) throw new Error('Falta BETTER_AUTH_URL')
  const previewHost = process.env.VERCEL_ENV === 'preview' ? process.env.VERCEL_URL : undefined
  const trustedOrigins = previewHost ? [`https://${previewHost}`] : []

  return betterAuth({
    appName: 'Aquaria',
    secret,
    baseURL,
    trustedOrigins,
    database: drizzleAdapter(getDb(), { provider: 'sqlite', schema }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => /^\$2[aby]\$/.test(hash)
          ? compare(password, hash.replace(/^\$2y\$/, '$2b$'))
          : verifyPassword({ hash, password }),
      },
      sendResetPassword: ({ user, url }) =>
        sendEmail(user.email, 'Restablece tu contraseña de Aquaria', 'Abre este enlace para crear una contraseña nueva.', url),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      sendVerificationEmail: ({ user, url }) =>
        sendEmail(user.email, 'Confirma tu correo en Aquaria', 'Abre este enlace para confirmar tu correo.', url),
    },
    plugins: [
      username({ minUsernameLength: 2, usernameValidator: (value) => /^\d+[\dk]$/i.test(value) }),
      nextCookies(),
    ],
  })
}

let auth: ReturnType<typeof configureAuth> | undefined

export function getAuth() {
  return auth ??= configureAuth()
}
