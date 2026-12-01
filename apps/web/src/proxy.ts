import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

/**
 * Auth boundary: unauthenticated users may only reach marketing/auth routes.
 * Authorisation (organisation membership) is enforced at the data boundary
 * in convex/auth.ts — never only in the UI.
 */
const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
