import React from 'react';
import { SignIn, SignUp } from '@clerk/clerk-react';
import { ExternalLink, ArrowRight } from 'lucide-react';
import { useAppAuth } from '../contexts/AuthContext';

interface AuthScreenProps {
  initialMode?: 'signin' | 'signup';
}

export function AuthScreen({ initialMode = 'signin' }: AuthScreenProps) {
  const { clerkEnabled, isIframe, signInLocalPreview } = useAppAuth();

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="text-center mb-8">
        <div className="w-12 h-12 bg-zinc-900 text-white rounded-xl flex items-center justify-center mx-auto mb-6 shadow-sm">
          <span className="font-bold text-xl tracking-tight">A</span>
        </div>
      </div>

      {isIframe || !clerkEnabled ? (
        <div className="mb-8 p-6 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm text-center shadow-sm space-y-4">
          <p className="font-bold text-base">
            {isIframe ? 'Embedded Preview Mode' : 'Local Preview Mode'}
          </p>
          <p className="text-amber-700">
            {isIframe
              ? 'Browser security settings block third-party authentication inside embedded previews. You can continue directly in preview mode or open the application in a new tab to sign in with Clerk.'
              : 'Clerk authentication is not configured in this environment. You can continue directly in local preview mode.'}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={() => signInLocalPreview(initialMode)}
              className="inline-flex items-center justify-center px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md font-medium transition-colors w-full sm:w-auto"
            >
              Continue in Preview
              <ArrowRight className="w-4 h-4 ml-2" />
            </button>
            {isIframe && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-medium transition-colors w-full sm:w-auto"
              >
                Open in New Tab
                <ExternalLink className="w-4 h-4 ml-2" />
              </a>
            )}
          </div>
        </div>
      ) : (
        <div className="flex justify-center min-h-[400px]">
          {initialMode === 'signin' ? (
            <SignIn routing="hash" fallbackRedirectUrl="/" />
          ) : (
            <SignUp routing="hash" fallbackRedirectUrl="/" />
          )}
        </div>
      )}
    </div>
  );
}
