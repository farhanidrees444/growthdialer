import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { pageNow } from '@/lib/v2/old-pages'
import { isNoindexHost, NOINDEX_HEADER_VALUE } from '@/lib/marketing/crawl'

/** Only growthdialer.com is indexable; app, admin and preview hosts are not. */
function withCrawlHeaders(request: NextRequest, response: NextResponse) {
  if (isNoindexHost(request.headers.get('host'))) {
    response.headers.set('X-Robots-Tag', NOINDEX_HEADER_VALUE)
  }
  return response
}

const PROTECTED = [
  '/dashboard', '/dialer', '/leads', '/call-logs', '/sequences', '/leaderboard',
  '/analytics', '/recordings', '/settings',
  '/team', '/numbers', '/my-numbers', '/incoming', '/calls', '/inbound', '/live-floor',
  '/coaching', '/workspace', '/billing', '/v2',
]
const isProtected = (path: string) => PROTECTED.some((r) => path === r || path.startsWith(`${r}/`))

function toLogin(request: NextRequest) {
  const path = request.nextUrl.pathname
  const login = new URL('/login', request.url)
  if (path === '/billing' || path.startsWith('/billing/')) login.searchParams.set('next', `${path}${request.nextUrl.search}`)
  return NextResponse.redirect(login)
}

export async function proxy(request: NextRequest) {
  return withCrawlHeaders(request, await handle(request))
}

async function handle(request: NextRequest): Promise<NextResponse> {
  // No session cookie: a visitor on the website, or signed out. Nothing to look up.
  if (!request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token/.test(name))) {
    return isProtected(request.nextUrl.pathname) ? toLogin(request) : NextResponse.next({ request })
  }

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

  const authRoutes = ['/login', '/signup']
  const path = request.nextUrl.pathname

  if (!user && isProtected(path)) return toLogin(request)

  // Signed in: the sign-in pages open the app, and every address of the old app opens its new page.
  if (user) {
    const now = authRoutes.includes(path) ? '/v2' : pageNow(path)
    if (now) {
      const redirect = NextResponse.redirect(new URL(now, request.url))
      // A session renewed on this request must reach the browser with the redirect too.
      supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
      return redirect
    }
  }

  return supabaseResponse
}

export const config = {
  // API routes check the session themselves (lib/supabase/server.ts, which also renews the cookie),
  // so running this first only did the same lookup twice.
  matcher: ['/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
