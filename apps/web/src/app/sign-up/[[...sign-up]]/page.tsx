import { Suspense } from 'react';
import { SignUp } from '@clerk/nextjs';

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <SignUp />
      </Suspense>
    </main>
  );
}
