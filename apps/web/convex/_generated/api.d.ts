/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assetExplorer from "../assetExplorer.js";
import type * as assets from "../assets.js";
import type * as audit from "../audit.js";
import type * as auth from "../auth.js";
import type * as datasetReviews from "../datasetReviews.js";
import type * as datasetVersions from "../datasetVersions.js";
import type * as decisionWorkspace from "../decisionWorkspace.js";
import type * as decisions from "../decisions.js";
import type * as demo from "../demo.js";
import type * as estimatedStates from "../estimatedStates.js";
import type * as evidence from "../evidence.js";
import type * as evidenceRules from "../evidenceRules.js";
import type * as experimentInternals from "../experimentInternals.js";
import type * as experimentRuns from "../experimentRuns.js";
import type * as experiments from "../experiments.js";
import type * as ingestion from "../ingestion.js";
import type * as inspections from "../inspections.js";
import type * as interventions from "../interventions.js";
import type * as missions from "../missions.js";
import type * as modelFeedback from "../modelFeedback.js";
import type * as modelVersions from "../modelVersions.js";
import type * as observations from "../observations.js";
import type * as organizations from "../organizations.js";
import type * as outcomes from "../outcomes.js";
import type * as predictions from "../predictions.js";
import type * as reasoning from "../reasoning.js";
import type * as reasoningInputs from "../reasoningInputs.js";
import type * as scenarioAuthoring from "../scenarioAuthoring.js";
import type * as scenarioDatasets from "../scenarioDatasets.js";
import type * as scenarioLab from "../scenarioLab.js";
import type * as sensors from "../sensors.js";
import type * as shadowEvaluations from "../shadowEvaluations.js";
import type * as trainingRuns from "../trainingRuns.js";
import type * as validation from "../validation.js";
import type * as workspace from "../workspace.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assetExplorer: typeof assetExplorer;
  assets: typeof assets;
  audit: typeof audit;
  auth: typeof auth;
  datasetReviews: typeof datasetReviews;
  datasetVersions: typeof datasetVersions;
  decisionWorkspace: typeof decisionWorkspace;
  decisions: typeof decisions;
  demo: typeof demo;
  estimatedStates: typeof estimatedStates;
  evidence: typeof evidence;
  evidenceRules: typeof evidenceRules;
  experimentInternals: typeof experimentInternals;
  experimentRuns: typeof experimentRuns;
  experiments: typeof experiments;
  ingestion: typeof ingestion;
  inspections: typeof inspections;
  interventions: typeof interventions;
  missions: typeof missions;
  modelFeedback: typeof modelFeedback;
  modelVersions: typeof modelVersions;
  observations: typeof observations;
  organizations: typeof organizations;
  outcomes: typeof outcomes;
  predictions: typeof predictions;
  reasoning: typeof reasoning;
  reasoningInputs: typeof reasoningInputs;
  scenarioAuthoring: typeof scenarioAuthoring;
  scenarioDatasets: typeof scenarioDatasets;
  scenarioLab: typeof scenarioLab;
  sensors: typeof sensors;
  shadowEvaluations: typeof shadowEvaluations;
  trainingRuns: typeof trainingRuns;
  validation: typeof validation;
  workspace: typeof workspace;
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
