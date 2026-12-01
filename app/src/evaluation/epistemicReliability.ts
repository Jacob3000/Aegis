import { PolicyInformationSnapshot } from '../domain/policy';

export const epistemicReliabilityVersion = 'epistemicReliability-v0.1';

export type EpistemicReliabilityLevel = 'High' | 'Moderate' | 'Low' | 'Insufficient';

export interface EpistemicReliabilityContributors {
    sensorCoverageScore: number;        // 0-100
    evidenceAgreementScore: number;     // 0-100
    stateUncertaintyScore: number;      // 0-100
    predictionUncertaintyScore: number; // 0-100
    predictionStabilityScore: number;   // 0-100
    evidenceRecencyScore: number;       // 0-100
}

export interface EpistemicReliabilityComponents {
    sensorCoverage: number;          // 0.0 to 1.0 (proportion of active, valid sensor channels)
    evidenceAgreement: 'Strong' | 'Moderate' | 'Weak' | 'Conflicting' | 'Insufficient';
    stateUncertainty: 'Low' | 'Moderate' | 'High' | 'Insufficient';
    predictionUncertainty: 'Low' | 'Moderate' | 'High' | 'Insufficient';
    predictionStability: 'Stable' | 'Drifting' | 'Erratic' | 'Unknown';
    evidenceRecency: number;         // Days since latest valid reading (0 = current day, 1 = 1 day ago)
    missingDataDensity: number;      // 0.0 to 1.0 (fraction of missing or dropped readings)
    reliabilityLevel: EpistemicReliabilityLevel;
    reliabilityScore: number;        // 0 to 100 composite indicator
    contributors: EpistemicReliabilityContributors;
    informationGaps: string[];
    epistemicReliabilityVersion: string;
}

/**
 * Calculates Epistemic Reliability for the current decision snapshot.
 * CRITICAL RESEARCH CONSTRAINT:
 * Only uses decision-time snapshot information available to Aegis.
 * GroundTruth is STRICTLY FORBIDDEN and never accessed.
 */
export function calculateEpistemicReliability(snapshot: PolicyInformationSnapshot): EpistemicReliabilityComponents {
    const sit = snapshot.decisionSituation;
    const currentState = sit.currentEstimatedState;
    const prediction = sit.currentPrediction;
    const informationGaps = [
        ...(sit.informationGaps || []),
        ...(currentState.informationGaps || [])
    ];

    // 1. Sensor Coverage & Missing Data Density
    // Expected sensors: Vibration, Temperature, Speed, Load, Stress, Power (6 total)
    const totalExpectedSensors = 6;
    let missingOrDroppedSensors = 0;

    // Check information gaps for explicit sensor dropout or missing mentions
    for (const gap of informationGaps) {
        const lower = gap.toLowerCase();
        if (lower.includes('sensor') || lower.includes('unavailable') || lower.includes('dropout') || lower.includes('missing')) {
            missingOrDroppedSensors++;
        }
    }

    // Check state indicators and trends for available sensors
    const trends = currentState.trends || {
        primarySignals: [],
        supportingSignals: [],
        neutralSignals: [],
        conflictingSignals: []
    };

    const hasVib = currentState.stateIndicators?.['Est. Vib'] !== undefined && currentState.stateIndicators['Est. Vib'] !== 'NaN';
    const hasTemp = currentState.stateIndicators?.['Est. Temp'] !== undefined && currentState.stateIndicators['Est. Temp'] !== 'NaN';
    
    let activeSensors = totalExpectedSensors - Math.min(totalExpectedSensors - 1, missingOrDroppedSensors);
    if (!hasVib) activeSensors = Math.max(1, activeSensors - 1);
    if (!hasTemp) activeSensors = Math.max(1, activeSensors - 1);

    const sensorCoverage = Math.max(0, Math.min(1.0, activeSensors / totalExpectedSensors));
    const missingDataDensity = Math.max(0, Math.min(1.0, 1.0 - sensorCoverage));

    // 2. Evidence Agreement (cross-sensor consistency)
    let evidenceAgreement: EpistemicReliabilityComponents['evidenceAgreement'] = currentState.evidenceAgreement || 'Moderate';
    if (trends.conflictingSignals && trends.conflictingSignals.length > 0) {
        evidenceAgreement = 'Conflicting';
    }

    // 3. State Uncertainty (from estimator confidence level and range width)
    let stateUncertainty: EpistemicReliabilityComponents['stateUncertainty'] = 'Moderate';
    if (currentState.confidenceLevel === 'High') {
        const rangeWidth = currentState.range ? (currentState.range.upperBound - currentState.range.lowerBound) : 0.1;
        stateUncertainty = rangeWidth <= 0.15 ? 'Low' : 'Moderate';
    } else if (currentState.confidenceLevel === 'Moderate') {
        stateUncertainty = 'Moderate';
    } else if (currentState.confidenceLevel === 'Low') {
        stateUncertainty = 'High';
    } else if (currentState.confidenceLevel === 'Insufficient' || currentState.estimatedDegradation === 'Unknown') {
        stateUncertainty = 'Insufficient';
    }

    // 4. Prediction Uncertainty (from prediction horizons confidence & range spread)
    let predictionUncertainty: EpistemicReliabilityComponents['predictionUncertainty'] = 'Moderate';
    if (!prediction || !prediction.horizons || prediction.horizons.length === 0) {
        predictionUncertainty = 'Insufficient';
    } else {
        const h14 = prediction.horizons.find(h => h.horizonDays === 14) || prediction.horizons[0];
        if (h14.confidence === 'High') {
            predictionUncertainty = 'Low';
        } else if (h14.confidence === 'Moderate') {
            predictionUncertainty = 'Moderate';
        } else if (h14.confidence === 'Low') {
            predictionUncertainty = 'High';
        } else {
            predictionUncertainty = 'Insufficient';
        }
    }

    // 5. Prediction Stability (trajectory consistency across horizons & uncertainty drivers)
    let predictionStability: EpistemicReliabilityComponents['predictionStability'] = 'Stable';
    if (!prediction || !prediction.horizons || prediction.horizons.length === 0) {
        predictionStability = 'Unknown';
    } else {
        const h7 = prediction.horizons.find(h => h.horizonDays === 7);
        const h14 = prediction.horizons.find(h => h.horizonDays === 14);
        const hasUncertaintyDrivers = prediction.horizons.some(h => (h.uncertaintyDrivers || []).length > 1);

        if (hasUncertaintyDrivers || evidenceAgreement === 'Conflicting') {
            predictionStability = 'Erratic';
        } else if (h7 && h14) {
            const est7 = typeof h7.centralEstimate === 'number' ? h7.centralEstimate : 0;
            const est14 = typeof h14.centralEstimate === 'number' ? h14.centralEstimate : 0;
            if (h14.trajectory === 'Accelerating' || (est14 - est7 > 0.2)) {
                predictionStability = 'Drifting';
            } else {
                predictionStability = 'Stable';
            }
        }
    }

    // 6. Evidence Recency (simulated days since latest valid observation)
    // In our discrete simulation, recency is 0 if current day has active readings, or >0 if dropped
    const evidenceRecency = sensorCoverage < 0.5 ? 1 : 0;

    // 7. Component Scores (0 to 100)
    const sensorCoverageScore = Math.round(sensorCoverage * 100);

    let evidenceAgreementScore = 75;
    if (evidenceAgreement === 'Strong') evidenceAgreementScore = 100;
    else if (evidenceAgreement === 'Moderate') evidenceAgreementScore = 75;
    else if (evidenceAgreement === 'Weak') evidenceAgreementScore = 40;
    else if (evidenceAgreement === 'Conflicting') evidenceAgreementScore = 15;
    else if (evidenceAgreement === 'Insufficient') evidenceAgreementScore = 5;

    let stateUncertaintyScore = 70;
    if (stateUncertainty === 'Low') stateUncertaintyScore = 100;
    else if (stateUncertainty === 'Moderate') stateUncertaintyScore = 70;
    else if (stateUncertainty === 'High') stateUncertaintyScore = 35;
    else if (stateUncertainty === 'Insufficient') stateUncertaintyScore = 10;

    let predictionUncertaintyScore = 70;
    if (predictionUncertainty === 'Low') predictionUncertaintyScore = 100;
    else if (predictionUncertainty === 'Moderate') predictionUncertaintyScore = 70;
    else if (predictionUncertainty === 'High') predictionUncertaintyScore = 35;
    else if (predictionUncertainty === 'Insufficient') predictionUncertaintyScore = 10;

    let predictionStabilityScore = 100;
    if (predictionStability === 'Stable') predictionStabilityScore = 100;
    else if (predictionStability === 'Drifting') predictionStabilityScore = 65;
    else if (predictionStability === 'Erratic') predictionStabilityScore = 25;
    else if (predictionStability === 'Unknown') predictionStabilityScore = 10;

    const evidenceRecencyScore = Math.max(0, 100 - (evidenceRecency * 30));

    // Weighted composite score (transparent, interpretable)
    const reliabilityScore = Math.round(
        0.25 * sensorCoverageScore +
        0.25 * evidenceAgreementScore +
        0.20 * stateUncertaintyScore +
        0.15 * predictionUncertaintyScore +
        0.10 * predictionStabilityScore +
        0.05 * evidenceRecencyScore
    );

    let reliabilityLevel: EpistemicReliabilityLevel = 'Moderate';
    if (reliabilityScore >= 80) reliabilityLevel = 'High';
    else if (reliabilityScore >= 60) reliabilityLevel = 'Moderate';
    else if (reliabilityScore >= 35) reliabilityLevel = 'Low';
    else reliabilityLevel = 'Insufficient';

    return {
        sensorCoverage,
        evidenceAgreement,
        stateUncertainty,
        predictionUncertainty,
        predictionStability,
        evidenceRecency,
        missingDataDensity,
        reliabilityLevel,
        reliabilityScore,
        contributors: {
            sensorCoverageScore,
            evidenceAgreementScore,
            stateUncertaintyScore,
            predictionUncertaintyScore,
            predictionStabilityScore,
            evidenceRecencyScore
        },
        informationGaps,
        epistemicReliabilityVersion
    };
}
