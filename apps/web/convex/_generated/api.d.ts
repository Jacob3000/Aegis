/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assets from "../assets.js";
import type * as audit from "../audit.js";
import type * as auth from "../auth.js";
import type * as decisions from "../decisions.js";
import type * as estimatedStates from "../estimatedStates.js";
import type * as inspections from "../inspections.js";
import type * as interventions from "../interventions.js";
import type * as missions from "../missions.js";
import type * as observations from "../observations.js";
import type * as organizations from "../organizations.js";
import type * as outcomes from "../outcomes.js";
import type * as predictions from "../predictions.js";
import type * as sensors from "../sensors.js";
import type * as validation from "../validation.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assets: typeof assets;
  audit: typeof audit;
  auth: typeof auth;
  decisions: typeof decisions;
  estimatedStates: typeof estimatedStates;
  inspections: typeof inspections;
  interventions: typeof interventions;
  missions: typeof missions;
  observations: typeof observations;
  organizations: typeof organizations;
  outcomes: typeof outcomes;
  predictions: typeof predictions;
  sensors: typeof sensors;
  validation: typeof validation;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
