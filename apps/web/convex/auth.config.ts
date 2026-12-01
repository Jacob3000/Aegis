/**
 * Convex ↔ Clerk JWT integration.
 * Requires env CLERK_JWT_ISSUER_DOMAIN (Clerk Frontend API URL),
 * declared in convex.config.ts and set via `npx convex env set`.
 * This file is read by `npx convex dev` / `npx convex deploy`.
 */
import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

export default {
  providers: [
    {
      domain: env.CLERK_JWT_ISSUER_DOMAIN as string,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
