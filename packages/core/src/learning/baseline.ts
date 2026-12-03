import type { RegressionPoint } from './types';

/**
 * Stage 6 first baseline models (AI_ML_LEARNING_SPEC §4): persistence and a
 * deterministic linear trend. Both are intentionally simple so candidate
 * models must beat a reproducible champion before any promotion is discussed.
 */

export type BaselineKind = 'persistence' | 'linear_trend';

export interface BaselinePoint {
  /** Monotonic time coordinate (e.g. day index or whole-day timestamp). */
  x: number;
  y: number;
}

export interface LinearTrendModel {
  kind: 'linear_trend';
  intercept: number;
  slope: number;
  trainingPoints: number;
}

export interface PersistenceModel {
  kind: 'persistence';
  lastX: number;
  lastY: number;
  trainingPoints: number;
}

export type BaselineModel = PersistenceModel | LinearTrendModel;

function validatePoints(points: BaselinePoint[]): void {
  if (points.length === 0) throw new Error('Baseline training requires at least one point');
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new Error('Baseline points must contain finite x and y');
    }
  }
}

export function fitPersistence(points: BaselinePoint[]): PersistenceModel {
  validatePoints(points);
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const last = sorted[sorted.length - 1];
  return { kind: 'persistence', lastX: last.x, lastY: last.y, trainingPoints: sorted.length };
}

/** Ordinary least squares y = intercept + slope·x. */
export function fitLinearTrend(points: BaselinePoint[]): LinearTrendModel {
  validatePoints(points);
  const n = points.length;
  const meanX = points.reduce((sum, p) => sum + p.x, 0) / n;
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (const point of points) {
    numerator += (point.x - meanX) * (point.y - meanY);
    denominator += (point.x - meanX) ** 2;
  }
  const slope = denominator === 0 ? 0 : numerator / denominator;
  return {
    kind: 'linear_trend',
    intercept: meanY - slope * meanX,
    slope,
    trainingPoints: n,
  };
}

export function fitBaseline(kind: BaselineKind, points: BaselinePoint[]): BaselineModel {
  return kind === 'persistence' ? fitPersistence(points) : fitLinearTrend(points);
}

export function predictBaseline(model: BaselineModel, x: number): number {
  if (!Number.isFinite(x)) throw new Error('Prediction x must be finite');
  if (model.kind === 'persistence') return model.lastY;
  return model.intercept + model.slope * x;
}

/**
 * Fit on the first `trainCount` chronological points, predict the remainder.
 * The holdout is never used for fitting, which keeps the comparison honest.
 */
export function evaluateBaseline(
  kind: BaselineKind,
  series: BaselinePoint[],
  trainCount: number
): { model: BaselineModel; predictions: RegressionPoint[] } {
  if (!Number.isInteger(trainCount) || trainCount <= 0 || trainCount >= series.length) {
    throw new Error('trainCount must leave at least one holdout point');
  }
  const sorted = [...series].sort((a, b) => a.x - b.x);
  const train = sorted.slice(0, trainCount);
  const holdout = sorted.slice(trainCount);
  const model = fitBaseline(kind, train);
  return {
    model,
    predictions: holdout.map((point) => ({
      actual: point.y,
      predicted: predictBaseline(model, point.x),
    })),
  };
}
