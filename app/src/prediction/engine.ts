import { EstimatedAssetState, Evidence, FutureStatePrediction, HorizonPrediction } from '../domain/models';

export interface PredictionConfig {
  horizons: number[];
  version: string;
}

export class PredictionEngine {
  private config: PredictionConfig;

  constructor(config: PredictionConfig = { horizons: [7, 14, 30], version: 'baseline-v0.1' }) {
    this.config = config;
  }

  public predictState(
    assetId: string,
    currentDay: number,
    currentState: EstimatedAssetState,
    stateHistory: EstimatedAssetState[],
    recentEvidence: Evidence[]
  ): FutureStatePrediction {
    
    const horizons = this.config.horizons;
    const horizonPredictions: HorizonPrediction[] = [];

    // Base inputs
    let currentDegradation = 0;
    if (typeof currentState.estimatedDegradation === 'number') {
      currentDegradation = currentState.estimatedDegradation;
    }

    // Determine Trend from stateHistory
    // Find slope of degradation over the history (if available)
    let trendPerDay = 0;
    let isTrendStable = false;
    
    if (stateHistory.length >= 2) {
      const validStates = stateHistory.filter(s => typeof s.estimatedDegradation === 'number');
      if (validStates.length >= 2) {
        // Simple linear regression over valid past states
        let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
        const n = validStates.length;
        
        validStates.forEach((state, i) => {
          // X = days ago relative to currentDay. For simplicity, just use index in array as proxy if sorted chronologically,
          // but better to parse the "Day X" from timestamp.
          const match = state.timestamp.match(/Day (\d+)/);
          const x = match ? parseInt(match[1], 10) : i;
          const y = state.estimatedDegradation as number;
          sumX += x;
          sumY += y;
          sumXY += x * y;
          sumXX += x * x;
        });

        const denominator = (n * sumXX - sumX * sumX);
        if (denominator !== 0) {
          trendPerDay = (n * sumXY - sumX * sumY) / denominator;
        }

        // Assess stability: variance of recent deltas? Just check if R^2 is decent, 
        // or a simple heuristic: standard deviation of points from the trend line.
        let sqErr = 0;
        validStates.forEach(state => {
          const match = state.timestamp.match(/Day (\d+)/);
          const x = match ? parseInt(match[1], 10) : 0;
          const y = state.estimatedDegradation as number;
          // y = mx + b
          const b = (sumY - trendPerDay * sumX) / n;
          const predictedY = trendPerDay * x + b;
          sqErr += Math.pow(y - predictedY, 2);
        });
        
        const meanSqErr = sqErr / n;
        isTrendStable = meanSqErr < 0.005; // Tight fit
      }
    }

    // Bounding trend to sensible physics (e.g., assets generally don't heal, though noise can make trend negative)
    // For prediction, we typically assume degradation doesn't reverse significantly.
    if (trendPerDay < -0.005) {
       trendPerDay = 0; // Don't project massive healing
    }

    let trajectoryLabel = 'Stable';
    if (trendPerDay > 0.01) trajectoryLabel = 'Accelerating';
    else if (trendPerDay > 0.002) trajectoryLabel = 'Increasing';
    else if (trendPerDay < -0.002) trajectoryLabel = 'Decreasing';

    const baseAssumptions = [
      'Current operating regime continues.',
      'No major external intervention occurs.'
    ];

    horizons.forEach(horizon => {
      // If current state is insufficient, prediction is insufficient
      if (currentState.estimatedDegradation === 'Unknown') {
        horizonPredictions.push({
          horizonDays: horizon,
          forecastTarget: `Day ${currentDay + horizon}`,
          centralEstimate: 'Unknown',
          range: null,
          predictedCondition: 'Unknown',
          trajectory: 'Unknown',
          confidence: 'Insufficient',
          uncertaintyDrivers: ['Current state estimate is insufficient.'],
          assumptions: baseAssumptions
        });
        return;
      }

      // Extrapolate
      let projectedDegradation = currentDegradation + (trendPerDay * horizon);
      projectedDegradation = Math.max(0, Math.min(1, projectedDegradation));

      // Calculate range
      let baseRangeWidth = currentState.range ? (currentState.range.upperBound - currentState.range.lowerBound) : 0.2;
      
      // Uncertainty propagates and widens over time.
      // E.g., add 0.02 width per day of horizon.
      let uncertaintyGrowth = horizon * 0.005; 
      
      // Add penalty if trend is unstable
      if (!isTrendStable) {
        uncertaintyGrowth += horizon * 0.005; 
      }

      const projectedWidth = baseRangeWidth + uncertaintyGrowth;
      
      const lowerBound = Math.max(0, projectedDegradation - projectedWidth / 2);
      const upperBound = Math.min(1, projectedDegradation + projectedWidth / 2);

      // Condition logic
      let condition = 'Healthy';
      if (projectedDegradation >= 0.85) condition = 'Critical';
      else if (projectedDegradation >= 0.65) condition = 'Severe degradation';
      else if (projectedDegradation >= 0.40) condition = 'Moderate degradation';
      else if (projectedDegradation >= 0.20) condition = 'Early degradation';
      
      // Prevent deterministic critical prediction claims
      if (condition === 'Critical') {
        condition = 'Projected toward critical condition';
      }

      // Confidence decay
      let horizonConfidence: HorizonPrediction['confidence'] = 'Low';
      if (currentState.confidenceLevel === 'High') {
        if (horizon <= 7 && isTrendStable) horizonConfidence = 'High';
        else if (horizon <= 14) horizonConfidence = 'Moderate';
      } else if (currentState.confidenceLevel === 'Moderate') {
        if (horizon <= 7) horizonConfidence = 'Moderate';
      }

      const drivers: string[] = [];
      if (currentState.confidenceLevel !== 'High') drivers.push('Wide current state estimate uncertainty.');
      if (!isTrendStable) drivers.push('Unstable recent degradation trend.');
      drivers.push(`Uncertainty of future operating load over ${horizon} days.`);
      if (horizon >= 30) drivers.push('Long prediction horizon.');
      
      if (currentState.informationGaps.length > 0) {
          drivers.push('Inherited information gaps from current state.');
      }

      horizonPredictions.push({
        horizonDays: horizon,
        forecastTarget: `Day ${currentDay + horizon}`,
        centralEstimate: projectedDegradation,
        range: { lowerBound, upperBound },
        predictedCondition: condition,
        trajectory: trajectoryLabel,
        confidence: horizonConfidence,
        uncertaintyDrivers: drivers,
        assumptions: baseAssumptions
      });
    });

    return {
      id: `pred-${assetId}-${currentDay}`,
      assetId,
      forecastOrigin: `Day ${currentDay}`,
      predictionVersion: this.config.version,
      timestamp: new Date().toISOString(),
      horizons: horizonPredictions,
      evidenceReferences: currentState.evidenceReferences
    };
  }
}
