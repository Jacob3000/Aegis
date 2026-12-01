import { Suspense } from 'react';
import { SignIn } from '@clerk/nextjs';

export default function SignInPage() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <SignIn />
      </Suspense>
    </main>
  );
}
