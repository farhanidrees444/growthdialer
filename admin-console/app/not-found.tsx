import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-subtle">404</p>
        <h1 className="mt-2 font-display text-[22px] font-semibold">Not here</h1>
        <Link href="/" className="mt-4 inline-block text-[13px] text-accent-text hover:underline">
          Go to the console
        </Link>
      </div>
    </main>
  );
}
