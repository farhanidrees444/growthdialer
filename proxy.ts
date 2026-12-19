import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isNoindexHost, NOINDEX_HEADER_VALUE } from '@/lib/marketing/crawl'

/** Only growthdialer.com is indexable; app, admin and preview hosts are not. */
function withCrawlHeaders(request: NextRequest, response: NextResponse) {
  if (isNoindexHost(request.headers.get('host'))) {
    response.headers.set('X-Robots-Tag', NOINDEX_HEADER_VALUE)
  }
  return response
}

export async function proxy(request: NextRequest) {
  return withCrawlHeaders(request, await handle(request))
}

async function handle(request: NextRequest): Promise<NextResponse> {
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
