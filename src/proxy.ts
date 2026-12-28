// src/proxy.ts
import { createServerClient } from '@supabase/ssr'
import { getAuth } from '@/lib/auth'
import { usesTursoAuth } from '@/db/app-client'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  if (usesTursoAuth()) {
    const pathname = request.nextUrl.pathname
    if (pathname === '/' || /^\/api\/auth\/(?:verify-email|reset-password\/[A-Za-z0-9_-]+)$/.test(pathname)) return NextResponse.next({ request })
    const session = await getAuth().api.getSession({
      headers: request.headers,
      query: { disableRefresh: true },
    })
    const isAuthPage = pathname.startsWith('/auth/')
    if (!session && pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }
    if (Boolean(session) === isAuthPage && pathname !== '/auth/reset-password') {
      const url = request.nextUrl.clone()
      url.pathname = session ? '/dashboard' : '/auth/login'
      url.search = ''
      return NextResponse.redirect(url)
    }
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const isAuthPage   = request.nextUrl.pathname.startsWith('/auth')
  const isPublicPath = request.nextUrl.pathname === '/'

  if (!user && !isAuthPage && !isPublicPath) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth/login'
    return NextResponse.redirect(url)
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!hatchery-sw[.]js|manifest[.]json|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}