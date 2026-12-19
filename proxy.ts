import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options))
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const protectedRoutes = [
    '/dashboard', '/dialer', '/leads', '/call-logs', '/sequences', '/leaderboard',
    '/analytics', '/recordings', '/settings',
    '/team', '/numbers', '/my-numbers', '/incoming', '/calls', '/inbound', '/live-floor',
    '/coaching', '/workspace', '/billing',
  ]
  const authRoutes = ['/login', '/signup']
  const path = request.nextUrl.pathname

  // admin.growthdialer.com serves only the founder panel (app/(admin)/admin).
  // Access is still checked in the admin layout; this only maps the host.
  const host = (request.headers.get('host') ?? '').split(':')[0].toLowerCase()
  if (host.startsWith('admin.')) {
    const isOpen =
      authRoutes.includes(path) ||
      path === '/forgot-password' ||
      path === '/reset-password' ||
      path.startsWith('/auth/') ||
      path.startsWith('/api/') ||
      path.startsWith('/_next/') ||
      path.startsWith('/brand/') ||
      /\.[a-z0-9]+$/i.test(path)
    if (isOpen) {
      if (user && authRoutes.includes(path)) return NextResponse.redirect(new URL('/', request.url))
      return supabaseResponse
    }
    if (!user) {
      const login = new URL('/login', request.url)
      login.searchParams.set('next', path === '/' ? '/admin' : path.startsWith('/admin') ? path : `/admin${path}`)
      return NextResponse.redirect(login)
    }
    const target = request.nextUrl.clone()
    target.pathname = path === '/' ? '/admin' : path.startsWith('/admin') ? path : `/admin${path}`
    const rewritten = NextResponse.rewrite(target, { request })
    supabaseResponse.cookies.getAll().forEach((c) => rewritten.cookies.set(c))
    rewritten.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return rewritten
  }

  if (!user && protectedRoutes.some(r => (path === r || path.startsWith(`${r}/`)))) {
    const login = new URL('/login', request.url)
    if (path === '/billing' || path.startsWith('/billing/')) login.searchParams.set('next', `${path}${request.nextUrl.search}`)
    return NextResponse.redirect(login)
  }

  if (user && authRoutes.includes(path)) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  if (user) {
    if (path === '/integrations') {
      return NextResponse.redirect(new URL('/dashboard/integrations', request.url))
    }
    if (path === '/my-numbers') {
      return NextResponse.redirect(new URL('/numbers', request.url))
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
