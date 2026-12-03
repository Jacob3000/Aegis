import type {
  CalibrationBin,
  CalibrationPoint,
  CalibrationReport,
  RegressionPoint,
} from './types';

function assertFinite(values: number[], name: string): void {
  for (const value of values) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`${name} must contain only finite numbers`);
    }
  }
}

export function mae(points: RegressionPoint[]): number {
  if (points.length === 0) throw new Error('mae requires at least one point');
  assertFinite(points.flatMap((p) => [p.actual, p.predicted]), 'regression points');
  return points.reduce((sum, p) => sum + Math.abs(p.actual - p.predicted), 0) / points.length;
}

export function rmse(points: RegressionPoint[]): number {
  if (points.length === 0) throw new Error('rmse requires at least one point');
  assertFinite(points.flatMap((p) => [p.actual, p.predicted]), 'regression points');
  const meanSquare =
    points.reduce((sum, p) => sum + (p.actual - p.predicted) ** 2, 0) / points.length;
  return Math.sqrt(meanSquare);
}

/** Mean signed error, predicted − actual. Positive means over-prediction. */
export function bias(points: RegressionPoint[]): number {
  if (points.length === 0) throw new Error('bias requires at least one point');
  assertFinite(points.flatMap((p) => [p.actual, p.predicted]), 'regression points');
  return points.reduce((sum, p) => sum + (p.predicted - p.actual), 0) / points.length;
}

export interface IntervalPoint {
  actual: number;
  lower: number;
  upper: number;
}

export function intervalCoverage(points: IntervalPoint[]): number {
  if (points.length === 0) throw new Error('intervalCoverage requires at least one point');
  for (const p of points) {
    if (![p.actual, p.lower, p.upper].every((n) => Number.isFinite(n))) {
      throw new Error('interval points must contain finite numbers');
    }
    if (p.lower > p.upper) throw new Error('interval lower bound must not exceed upper bound');
  }
  const covered = points.filter((p) => p.actual >= p.lower && p.actual <= p.upper).length;
  return covered / points.length;
}

export function calibrationReport(
  points: CalibrationPoint[],
  binCount = 10
): CalibrationReport {
  if (points.length === 0) throw new Error('calibrationReport requires at least one point');
  if (!Number.isInteger(binCount) || binCount <= 0) {
    throw new Error('binCount must be a positive integer');
  }
  for (const point of points) {
    if (!Number.isFinite(point.predictedProbability)) {
      throw new Error('predictedProbability must be finite');
    }
    if (point.predictedProbability < 0 || point.predictedProbability > 1) {
      throw new Error('predictedProbability must be between 0 and 1');
    }
    if (point.observed !== 0 && point.observed !== 1) {
      throw new Error('observed must be 0 or 1');
    }
  }

  const width = 1 / binCount;
  const bins: CalibrationBin[] = [];
  for (let i = 0; i < binCount; i += 1) {
    const lower = i * width;
    const upper = i === binCount - 1 ? 1 : (i + 1) * width;
    const members = points.filter((p) => {
      const inBin =
        i === binCount - 1
          ? p.predictedProbability >= lower && p.predictedProbability <= upper
          : p.predictedProbability >= lower && p.predictedProbability < upper;
      return inBin;
    });
    if (members.length === 0) continue;
    bins.push({
      lower,
      upper,
      count: members.length,
      meanPredicted:
        members.reduce((sum, p) => sum + p.predictedProbability, 0) / members.length,
      observedRate: members.reduce((sum, p) => sum + p.observed, 0) / members.length,
    });
  }

  const brierScore =
    points.reduce((sum, p) => sum + (p.predictedProbability - p.observed) ** 2, 0) /
    points.length;
  const expectedCalibrationError = bins.reduce(
    (sum, bin) => sum + (bin.count / points.length) * Math.abs(bin.observedRate - bin.meanPredicted),
    0
  );

  return { bins, brierScore, expectedCalibrationError };
}

/**
 * Subgroup reporting (DATA_STRATEGY §7 / EVALUATION §2): metrics must be
 * inspectable by asset type, regime, failure mode or data-quality group, not
 * only pooled.
 */
export function subgroupMetrics(
  points: RegressionPoint[]
): Record<string, Record<string, number>> {
  if (points.length === 0) throw new Error('subgroupMetrics requires at least one point');
  if (points.some((p) => !p.group || p.group.trim().length === 0)) {
    throw new Error('Every subgroup point must carry a group');
  }
  const groups = new Map<string, RegressionPoint[]>();
  for (const point of points) {
    const group = point.group as string;
    const bucket = groups.get(group) ?? [];
    bucket.push(point);
    groups.set(group, bucket);
  }
  const out: Record<string, Record<string, number>> = {};
  for (const [group, members] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    out[group] = {
      n: members.length,
      mae: mae(members),
      rmse: rmse(members),
      bias: bias(members),
    };
  }
  return out;
}

export function regressionReport(points: RegressionPoint[]): {
  n: number;
  mae: number;
  rmse: number;
  bias: number;
  subgroups: Record<string, Record<string, number>>;
} {
  return {
    n: points.length,
    mae: mae(points),
    rmse: rmse(points),
    bias: bias(points),
    subgroups: subgroupMetrics(points),
  };
}
