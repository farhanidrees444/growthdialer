import { NextRequest, NextResponse } from 'next/server';

// Retired checkout entry point from the previous billing system. Old links
// (e.g. signup `next` params) are forwarded to the current checkout page,
// which validates the selection and handles sign-in.
export function GET(request: NextRequest) {
  const target = new URL('/checkout', request.nextUrl.origin);
  for (const key of ['plan', 'cycle', 'seats']) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) target.searchParams.set(key, value);
  }
  return NextResponse.redirect(target);
}
