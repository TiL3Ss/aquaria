import { usesTursoAuth } from '@/db/app-client'
import { getAuth } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  const path = new URL(request.url).pathname
  if (!usesTursoAuth() || !/^\/api\/auth\/(?:verify-email|reset-password\/[A-Za-z0-9_-]+)$/.test(path)) {
    return new Response(null, { status: 404 })
  }
  return getAuth().handler(request)
}
