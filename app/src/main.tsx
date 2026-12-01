import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { ClerkProvider } from '@clerk/clerk-react';
import { DataProviderContainer } from './contexts/DataContext';
import { ClerkAuthBridge, PreviewAuthProvider, isEmbeddedIframe } from './contexts/AuthContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import App from './App.tsx';
import './index.css';

// Import your Publishable Key
// @ts-ignore
const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const inIframe = isEmbeddedIframe();
const canUseClerk = Boolean(PUBLISHABLE_KEY) && !inIframe;

const appTree = (
  <ErrorBoundary fallbackTitle="Application Error">
    <DataProviderContainer>
      <App />
    </DataProviderContainer>
  </ErrorBoundary>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {canUseClerk ? (
      <ClerkProvider publishableKey={PUBLISHABLE_KEY} afterSignOutUrl="/">
        <ClerkAuthBridge>{appTree}</ClerkAuthBridge>
      </ClerkProvider>
    ) : (
      <PreviewAuthProvider isIframe={inIframe}>{appTree}</PreviewAuthProvider>
    )}
  </StrictMode>,
);
