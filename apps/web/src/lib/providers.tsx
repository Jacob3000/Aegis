'use client';

import { ReactNode } from 'react';
import { ClerkProvider, useAuth } from '@clerk/nextjs';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { ConvexReactClient } from 'convex/react';

// Placeholder keeps `next build` prerenderable before Convex is linked.
// Runtime reads NEXT_PUBLIC_CONVEX_URL from .env.local (see .env.example).
const convex = new ConvexReactClient(
  process.env.NEXT_PUBLIC_CONVEX_URL ?? 'https://placeholder.convex.cloud'
);

function Providers({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: '#35d6e8',
          colorPrimaryForeground: '#041017',
          colorBackground: '#0a1017',
          colorForeground: '#e8f2fb',
          colorMutedForeground: '#7f95a8',
          colorInput: '#05080c',
          colorInputForeground: '#e8f2fb',
          colorNeutral: '#e8f2fb',
          colorDanger: '#ff6b7a',
          colorSuccess: '#3ddc97',
          colorWarning: '#f5b942',
          borderRadius: '0.375rem',
        },
      }}
    >
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}

export default Providers;
