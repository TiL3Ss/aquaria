import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { redirect } from 'next/navigation'
import { createClient } from '@/db/app-client'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const shell = new URL(request.url).searchParams.get('shell') === '1'
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: module } = await client.from('modules')
    .select('id').eq('slug', 'hat').eq('active', true).single()
  if (!module) redirect('/dashboard')

  // Serve the board only after authentication and isolate browser drafts by account.
  const account = createHash('sha256').update(user.id).digest('hex')
  const template = await readFile(join(process.cwd(), 'src/app/hatchery/recepcion/tablero.html'), 'utf8')
  return new Response(template.replace('__ACCOUNT__', shell ? 'offline' : account), {
    headers: {
      ...(shell ? { 'X-Aquaria-Shell': '1' } : {
        'Set-Cookie': 'aq_board=' + account + '; Path=/; SameSite=Lax; Max-Age=604800' + (process.env.NODE_ENV === 'production' ? '; Secure' : ''),
      }),
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'self'",
    },
  })
}