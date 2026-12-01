import { EstimatedAssetState, FutureStatePrediction } from '../domain/models';
import { DecisionSituation, DecisionAlternative, MissionModel, Constraint, DecisionAnalysis, DecisionQualityDimension } from '../domain/decision';

export class DecisionEngine {
  private version: string = 'baseline-v0.1';

  public analyzeSituation(
    decisionId: string,
    assetId: string,
    simulationDay: number,
    currentEstimatedState: EstimatedAssetState,
    currentPrediction: FutureStatePrediction,
    mission: MissionModel,
    constraints: Constraint[],
    timeAvailableDays: number,
    availableAlternatives: DecisionAlternative[]
  ): DecisionSituation {
    
    let urgency: 'Low' | 'Moderate' | 'High' | 'Critical' = 'Low';
    if (timeAvailableDays <= 1) urgency = 'Critical';
    else if (timeAvailableDays <= 3) urgency = 'High';
    else if (timeAvailableDays <= 7) urgency = 'Moderate';

    const informationGaps = currentEstimatedState.informationGaps || [];
    const uncertaintyLevel = currentPrediction.horizons[0]?.confidence === 'High' ? 'Low' : 'Moderate'; // Simplified

    const analysisResults: DecisionAnalysis[] = availableAlternatives.map(alt => {
      return this.analyzeAlternative(alt, currentEstimatedState, currentPrediction, mission, constraints, timeAvailableDays);
    });

    // Find leading alternative
    let leadingAlternativeId: string | undefined = undefined;
    let highestScore = -1;
    analysisResults.forEach(res => {
      if (res.isFeasible && res.aggregateScore > highestScore) {
        highestScore = res.aggregateScore;
        leadingAlternativeId = res.alternativeId;
      }
    });

    return {
      decisionId,
      assetId,
      simulationDay,
      currentEstimatedState,
      currentPrediction,
      mission,
      constraints,
      timeAvailableDays,
      urgency,
      informationGaps,
      uncertaintyLevel,
      decisionQualityConfiguration: this.getWeights(mission),
      source: 'Aegis Analysis',
      availableAlternatives,
      analysisResults,
      leadingAlternativeId,
      decisionEngineVersion: this.version
    };
  }

  private getWeights(mission: MissionModel) {
    let s: number = mission.objectives['safety']?.priority || 3;
    let c: number = mission.objectives['continuity']?.priority || 3;
    let cost: number = mission.objectives['cost']?.priority || 3;
    
    // Scale exponentially to make 5 really dominant
    s = Math.pow(s, 2);
    c = Math.pow(c, 2);
    cost = Math.pow(cost, 2);
    
    let total = s + c + cost;
    
    return {
      missionAlignment: 0.15,
      safety: (s / total) * 0.65,
      continuity: (c / total) * 0.65,
      cost: (cost / total) * 0.65,
      time: 0.05,
      information: 0.05,
      reversibility: 0.05,
      uncertainty: 0.05
    };
  }
  
  private getDefaultWeights() {
    return {
      missionAlignment: 0.25,
      safety: 0.25,
      continuity: 0.15,
      cost: 0.10,
      time: 0.10,
      information: 0.05,
      reversibility: 0.05,
      uncertainty: 0.05
    };
  }

  private analyzeAlternative(
    alt: DecisionAlternative,
    currentState: EstimatedAssetState,
    prediction: FutureStatePrediction,
    mission: MissionModel,
    constraints: Constraint[],
    timeAvailableDays: number
  ): DecisionAnalysis {
    let isFeasible = true;
    let infeasibilityReason = '';

    // Check time feasibility
    if (timeAvailableDays < alt.timeRequirementDays) {
      isFeasible = false;
      infeasibilityReason = `Not feasible within available decision time (${timeAvailableDays} days vs ${alt.timeRequirementDays} days).`;
    }

    // Check hard constraints
    constraints.forEach(c => {
      if (c.hardOrSoft === 'Hard') {
        if (c.name === 'Maximum downtime' && alt.estimatedDowntime > Number(c.value)) {
          isFeasible = false;
          infeasibilityReason = `Violates hard constraint: ${c.name} (${alt.estimatedDowntime} > ${c.value}).`;
        }
      }
    });

    const weights = this.getWeights(mission);
    
    // Normalize mission priorities to weights 0-1 range roughly, or just use them to calculate the dimension score.
    const safetyPriority = mission.objectives['safety']?.priority || 3;
    const continuityPriority = mission.objectives['continuity']?.priority || 3;
    const costPriority = mission.objectives['cost']?.priority || 3;

    // Calculate individual dimension scores (0-100)
    
    // Safety
    let safetyScore = 50;
    if (alt.safetyImpact === 'High') safetyScore = 90;
    else if (alt.safetyImpact === 'Moderate') safetyScore = 70;
    else if (alt.safetyImpact === 'Low') safetyScore = 30;

    // Continuity
    let continuityScore = 50;
    if (alt.continuityImpact === 'Positive') continuityScore = 90;
    else if (alt.continuityImpact === 'Minimal Disruption') continuityScore = 80;
    else if (alt.continuityImpact === 'Moderate Disruption') continuityScore = 50;
    else if (alt.continuityImpact === 'High Disruption') continuityScore = 20;

    // Cost (Higher score means BETTER, i.e., lower cost)
    let costScore = 50;
    if (alt.estimatedCost === 'Low') costScore = 90;
    else if (alt.estimatedCost === 'Moderate') costScore = 60;
    else if (alt.estimatedCost === 'High') costScore = 30;
    else if (alt.estimatedCost === 'Very High') costScore = 10;

    // Mission Alignment: Blend safety, continuity, cost scores weighted by mission priorities
    const totalPriority = safetyPriority + continuityPriority + costPriority;
    const missionAlignmentScore = totalPriority > 0 ? 
      ((safetyScore * safetyPriority) + (continuityScore * continuityPriority) + (costScore * costPriority)) / totalPriority 
      : 50;

    // Time (score based on how fast it is)
    let timeScore = 100 - (alt.timeRequirementDays * 10);
    if (timeScore < 0) timeScore = 0;

    // Information
    let infoScore = 50;
    if (alt.actionType === 'Information Gathering') infoScore = 95;
    else if (alt.informationImpact === 'High') infoScore = 90;
    else if (alt.informationImpact === 'Moderate') infoScore = 60;
    else if (alt.informationImpact === 'Low') infoScore = 30;

    // Reversibility
    let revScore = 50;
    if (alt.reversibility === 'High') revScore = 90;
    else if (alt.reversibility === 'Moderate') revScore = 60;
    else if (alt.reversibility === 'Low') revScore = 20;

    // Uncertainty
    let uncScore = 50; // Higher score means it handles uncertainty well or reduces it
    if (alt.uncertainties.length === 0) uncScore = 80;

    // Apply soft constraints penalty
    constraints.forEach(c => {
      if (c.hardOrSoft === 'Soft') {
         if (c.name === 'Prefer low downtime' && alt.estimatedDowntime > Number(c.value)) {
            continuityScore -= 20; // Penalize
         }
      }
    });

    const dimensions: Record<string, DecisionQualityDimension> = {
      missionAlignment: { name: 'Mission Alignment', score: missionAlignmentScore, weight: weights.missionAlignment, explanation: 'Based on mission priorities.' },
      safety: { name: 'Safety / Risk', score: safetyScore, weight: weights.safety, explanation: 'Impact on asset and operational safety.' },
      continuity: { name: 'Operational Continuity', score: continuityScore, weight: weights.continuity, explanation: 'Impact on uptime and operations.' },
      cost: { name: 'Lifecycle Cost', score: costScore, weight: weights.cost, explanation: 'Estimated financial impact.' },
      time: { name: 'Time', score: timeScore, weight: weights.time, explanation: 'Feasibility within time constraints.' },
      information: { name: 'Information Sufficiency', score: infoScore, weight: weights.information, explanation: 'Contribution to reducing information gaps.' },
      reversibility: { name: 'Reversibility', score: revScore, weight: weights.reversibility, explanation: 'Ability to undo or change course.' },
      uncertainty: { name: 'Uncertainty', score: uncScore, weight: weights.uncertainty, explanation: 'Robustness under uncertainty.' }
    };

    let aggregateScore = 0;
    for (const key in dimensions) {
      aggregateScore += dimensions[key].score * dimensions[key].weight;
    }

    if (!isFeasible) aggregateScore = 0;

    let qualityLevel: 'Excellent' | 'Strong' | 'Acceptable' | 'Weak' | 'Poor' | 'Infeasible' = 'Poor';
    if (!isFeasible) qualityLevel = 'Infeasible';
    else if (aggregateScore >= 80) qualityLevel = 'Excellent';
    else if (aggregateScore >= 65) qualityLevel = 'Strong';
    else if (aggregateScore >= 50) qualityLevel = 'Acceptable';
    else if (aggregateScore >= 35) qualityLevel = 'Weak';

    const tradeOffs = [];
    if (safetyScore > 70 && costScore < 40) tradeOffs.push('High safety but significant cost.');
    if (infoScore > 80 && continuityScore < 50) tradeOffs.push('Improves information but disrupts operations.');

    return {
      alternativeId: alt.id,
      isFeasible,
      infeasibilityReason,
      dimensions,
      aggregateScore,
      qualityLevel,
      advantages: [`Safety impact: ${alt.safetyImpact}`, `Continuity: ${alt.continuityImpact}`],
      disadvantages: [`Cost: ${alt.estimatedCost}`, `Downtime: ${alt.estimatedDowntime}h`],
      tradeOffs,
      informationDependencies: alt.assumptions,
      uncertainties: alt.uncertainties
    };
  }
}
