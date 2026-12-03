import { Suspense } from 'react';
import Link from 'next/link';
import { SignIn } from '@clerk/nextjs';

export default function SignInPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden px-6">
      <div aria-hidden className="pointer-events-none absolute inset-0 aegis-grid-glow" />
      <Link href="/" className="relative flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center border border-cyan-400/40 bg-cyan-400/10 font-mono text-sm font-semibold text-cyan-300">
          A
        </span>
        <span className="font-mono text-sm font-semibold uppercase tracking-[0.24em] text-zinc-950">
          Aegis
        </span>
      </Link>
      <div className="relative">
        <Suspense fallback={<p className="font-mono text-xs text-zinc-500">Loading…</p>}>
          <SignIn />
        </Suspense>
      </div>
    </main>
  );
}
