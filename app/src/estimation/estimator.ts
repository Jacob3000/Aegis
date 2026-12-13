import { Evidence, EstimatedAssetState, InspectionResult } from '../domain/models';

export interface EstimatorConfig {
  windowDays: number;
}

export const DISAGREEMENT_VARIANCE_THRESHOLDS = {
  strongMax: 0.015,
  moderateMax: 0.040,
  weakMax: 0.075
} as const;

export const HIGH_CONFIDENCE_UNCERTAINTY_FLOOR = 0.08;

/**
 * Classifies evidence agreement on the [0, 1] degradation scale using the Stage 4E.1a.1
 * recalibrated candidate variance thresholds:
 * - variance < 0.015: Strong (requires >= 2 independent sources; 1 source is capped at Moderate)
 * - variance < 0.040: Moderate
 * - variance < 0.075: Weak
 * - variance >= 0.075: Conflicting
 */
export function classifyEvidenceAgreement(
  variance: number,
  independentSourceCount: number
): EstimatedAssetState['evidenceAgreement'] {
  if (independentSourceCount <= 0) return 'Insufficient';
  if (variance >= DISAGREEMENT_VARIANCE_THRESHOLDS.weakMax) return 'Conflicting';
  if (variance >= DISAGREEMENT_VARIANCE_THRESHOLDS.moderateMax) return 'Weak';
  if (variance >= DISAGREEMENT_VARIANCE_THRESHOLDS.strongMax) return 'Moderate';
  return independentSourceCount >= 2 ? 'Strong' : 'Moderate';
}

export class StateEstimator {
  private config: EstimatorConfig;

  constructor(config: EstimatorConfig = { windowDays: 14 }) {
    this.config = config;
  }

  public estimateState(assetId: string, currentDay: number, evidenceHistory: Evidence[]): EstimatedAssetState {
    const windowDays = this.config.windowDays;
    const startDay = Math.max(0, currentDay - windowDays + 1);
    const effectiveWindow = currentDay - startDay + 1;
    
    // Group sensor evidence by day and source
    // timestamp is "Day X"
    const evidenceInWindow = evidenceHistory.filter(e => {
      const match = e.timestamp.match(/Day (\d+)/);
      if (match) {
        const day = parseInt(match[1], 10);
        return day <= currentDay && day >= startDay;
      }
      return false;
    });

    const sensorEvidenceInWindow = evidenceInWindow.filter(e => e.type !== 'Inspection');

    // Stage 4E.1a / 4E.1a.1: Identify valid Inspection Evidence within its recency/validity window
    const validInspectionEntries = evidenceHistory
      .filter(e => e.type === 'Inspection' && e.status === 'active')
      .map(e => {
        const match = e.timestamp.match(/Day (\d+)/);
        const inspDay = typeof e.provenance?.completedDay === 'number'
          ? e.provenance.completedDay
          : (match ? parseInt(match[1], 10) : -1);
        const validityWindowDays: number =
          e.provenance?.validityWindowDays ??
          e.provenance?.inspectionResult?.validityWindowDays ??
          5;
        const age = currentDay - inspDay;
        const isValid = inspDay >= 0 && age >= 0 && age <= validityWindowDays;
        const recencyFactor = isValid ? Math.max(0.25, 1.0 - (age / (validityWindowDays + 1))) : 0;
        return { evidence: e, inspDay, validityWindowDays, age, isValid, recencyFactor };
      })
      .filter(entry => entry.isValid)
      .sort((a, b) => b.inspDay - a.inspDay);

    const latestInspection = validInspectionEntries.length > 0 ? validInspectionEntries[0] : null;
    const latestInspResult: InspectionResult | undefined = latestInspection?.evidence.provenance?.inspectionResult;

    const groupedByDayAndSource: Record<number, Record<string, Evidence>> = {};
    for (let day = startDay; day <= currentDay; day++) {
      groupedByDayAndSource[day] = {};
    }

    sensorEvidenceInWindow.forEach(e => {
      const match = e.timestamp.match(/Day (\d+)/);
      if (match) {
        const day = parseInt(match[1], 10);
        groupedByDayAndSource[day][e.source] = e;
      }
    });

    // Track sensors verified or explicitly flagged as faulty/drifted by an active (non-expired) field inspection
    const verifiedByInspection = new Set<string>();
    const calibratedByInspection: Record<string, number> = {};
    const faultyByInspection = new Set<string>();

    if (latestInspection) {
      const verifications = latestInspResult?.sensorVerifications || latestInspection.evidence.provenance?.sensorVerifications;
      if (Array.isArray(verifications)) {
        for (const v of verifications) {
          if (v && v.verifiedWorking) {
            verifiedByInspection.add(v.sensorType);
            if (typeof v.calibratedReading === 'number' && !isNaN(v.calibratedReading)) {
              calibratedByInspection[v.sensorType] = v.calibratedReading;
            }
            if (v.faultyOrDrifted === true) {
              faultyByInspection.add(v.sensorType);
            }
          }
        }
      }
      const verifiedList = latestInspection.evidence.provenance?.verifiedSensors;
      if (Array.isArray(verifiedList)) {
        for (const s of verifiedList) {
          if (typeof s === 'string') verifiedByInspection.add(s);
        }
      }
      const faultyList = latestInspection.evidence.provenance?.faultySensors;
      if (Array.isArray(faultyList)) {
        for (const s of faultyList) {
          if (typeof s === 'string') faultyByInspection.add(s);
        }
      }
    }

    // Extract PURE online features for each sensor (preserving online sensor observations)
    const sensors = ['Vibration', 'Temperature', 'Speed', 'Load', 'Stress', 'Power'];
    const features: Record<string, {
      values: number[];
      observedDays: number[];
      mean: number;
      median: number;
      trend: number;
      missingCount: number;
      recentValue: number | null;
      recentDay: number;
    }> = {};

    sensors.forEach(sensor => {
      const values: number[] = [];
      const observedDays: number[] = [];
      let missingCount = 0;
      let recentValue: number | null = null;
      let recentDay = -1;

      for (let day = startDay; day <= currentDay; day++) {
        const ev = groupedByDayAndSource[day]?.[sensor];
        if (ev && ev.status === 'active' && ev.value !== 'N/A') {
          const val = parseFloat(ev.value as string);
          if (!isNaN(val)) {
            values.push(val);
            observedDays.push(day);
            if (day > recentDay) {
              recentDay = day;
              recentValue = val;
            }
          } else {
            missingCount++;
          }
        } else {
          missingCount++;
        }
      }

      const mean = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
      const sorted = [...values].sort((a, b) => a - b);
      const median = sorted.length > 0
        ? (sorted.length % 2 === 0
            ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
            : sorted[Math.floor(sorted.length / 2)])
        : 0;
      
      // Simple trend (slope over time indices)
      let trend = 0;
      if (values.length > 1) {
        const xMean = (values.length - 1) / 2;
        let num = 0, den = 0;
        for (let i = 0; i < values.length; i++) {
          num += (i - xMean) * (values[i] - mean);
          den += Math.pow(i - xMean, 2);
        }
        trend = den !== 0 ? num / den : 0;
      }

      features[sensor] = { values, observedDays, mean, median, trend, missingCount, recentValue, recentDay };
    });

    // Determine per-channel provenance and distinguish live online telemetry from inspection recovery/recalibration
    const channelProvenance: Record<string, 'OnlineSensor' | 'InspectionRecovered' | 'InspectionRecalibrated' | 'Unavailable'> = {};
    sensors.forEach(s => {
      const hasValidOnline = features[s].missingCount <= effectiveWindow / 2 && features[s].values.length > 0;
      const isVerified = Boolean(latestInspection && verifiedByInspection.has(s) && calibratedByInspection[s] !== undefined);
      const isFaulty = isVerified && faultyByInspection.has(s);

      const hasNonFaultyHistory = features[s].values.length > 0 && !faultyByInspection.has(s);
      if (hasValidOnline && !isFaulty) {
        channelProvenance[s] = 'OnlineSensor';
      } else if (hasValidOnline && isFaulty) {
        channelProvenance[s] = 'InspectionRecalibrated';
      } else if (!hasValidOnline && isVerified) {
        channelProvenance[s] = 'InspectionRecovered';
      } else if (!hasValidOnline && latestInspection && hasNonFaultyHistory && !isVerified) {
        // Stage 4E.1a.2: a failed current verification must not erase valid non-faulty history.
        channelProvenance[s] = 'OnlineSensor';
      } else {
        channelProvenance[s] = 'Unavailable';
      }
    });

    // Information Gaps
    const informationGaps: string[] = [];
    const droppedOnCurrentDay = sensors.filter(s => {
      const ev = groupedByDayAndSource[currentDay]?.[s];
      return !ev || ev.status !== 'active' || ev.value === 'N/A';
    });
    const unverifiedDroppedOnCurrentDay = droppedOnCurrentDay.filter(s => !verifiedByInspection.has(s));

    if (unverifiedDroppedOnCurrentDay.length > 0) {
      informationGaps.push(`Sensor dropout: ${unverifiedDroppedOnCurrentDay.join(', ')} unavailable on current decision day.`);
    }
    if (features['Vibration'].missingCount > effectiveWindow / 2 && !verifiedByInspection.has('Vibration')) {
      informationGaps.push(`Sensor Vibration data missing for ${features['Vibration'].missingCount} of the last ${effectiveWindow} days.`);
    }
    if (evidenceInWindow.length === 0 && !latestInspection) {
      informationGaps.push("No recent sensor observations available.");
    }
    const missingSensors = sensors.filter(s => features[s].missingCount === effectiveWindow && !verifiedByInspection.has(s));
    if (missingSensors.length > 0) {
      informationGaps.push(`Missing sensor data for: ${missingSensors.join(', ')}.`);
    }

    const availableCount = sensors.filter(s => features[s].missingCount < effectiveWindow || verifiedByInspection.has(s)).length;

    const allWindowReferences = [
      ...sensorEvidenceInWindow.map(e => e.id),
      ...validInspectionEntries.map(entry => entry.evidence.id)
    ];

    if ((evidenceInWindow.length === 0 && !latestInspection) || (availableCount < 3 && !latestInspection) || (features['Vibration'].missingCount === effectiveWindow && !verifiedByInspection.has('Vibration') && !latestInspection)) {
      return {
        assetId,
        timestamp: `Day ${currentDay}`,
        condition: 'Unknown',
        health: 'Unknown',
        stateIndicators: {},
        confidence: 0,
        evidenceReferences: allWindowReferences,
        stateExplanation: 'Insufficient evidence to form a reliable estimate.',
        estimatedDegradation: 'Unknown',
        range: null,
        confidenceLevel: 'Insufficient',
        evidenceAgreement: 'Insufficient',
        informationGaps,
        trends: { primarySignals: [], supportingSignals: [], neutralSignals: [], conflictingSignals: [] },
        source: 'Aegis State Estimator',
        estimatorVersion: 'baseline-v0.1',
        channelProvenance,
        independentSourceCount: 0
      };
    }

    // Baselines and normalizations
    // Nominal Load is 75%. If load is > 85%, expect higher temp and vib.
    const loadMedian = features['Load'].values.length > 0
      ? features['Load'].median
      : (calibratedByInspection['Load'] ?? 75);
    const isHighLoad = loadMedian > 85;
    const isLowLoad = loadMedian < 60;

    const computeSensorDegradation = (sensor: string, val: number, refLoad: number): number => {
      if (sensor === 'Vibration') {
        const loadOffsetVib = 0.05 * (refLoad - 70);
        return Math.max(0, Math.min(1, (val - 1.0 - loadOffsetVib) / 5.0));
      }
      if (sensor === 'Temperature') {
        const loadOffsetTemp = 0.5 * (refLoad - 70);
        return Math.max(0, Math.min(1, (val - 60.0 - loadOffsetTemp) / 30.0));
      }
      if (sensor === 'Stress') {
        return Math.max(0, Math.min(1, (val - 100 - 0.8 * refLoad) / 50.0));
      }
      if (sensor === 'Power') {
        return Math.max(0, Math.min(1, (20 * refLoad - val) / 100.0));
      }
      return 0;
    };

    const getObservedDaysLoadMedian = (observedDays: number[]): number => {
      if (observedDays.length === 0) return loadMedian;
      const loads: number[] = [];
      for (const d of observedDays) {
        const ev = groupedByDayAndSource[d]?.['Load'];
        if (ev && ev.status === 'active' && ev.value !== 'N/A') {
          const v = parseFloat(ev.value as string);
          if (!isNaN(v)) loads.push(v);
        }
      }
      if (loads.length === 0) return loadMedian;
      const sorted = [...loads].sort((a, b) => a - b);
      return sorted.length % 2 === 0
        ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
        : sorted[Math.floor(sorted.length / 2)];
    };

    // Pure online degradation estimates
    const onlineVibD = computeSensorDegradation('Vibration', features['Vibration'].median, loadMedian);
    const onlineTempD = computeSensorDegradation('Temperature', features['Temperature'].median, loadMedian);
    const onlineStressD = computeSensorDegradation('Stress', features['Stress'].median, loadMedian);
    const onlinePowerD = computeSensorDegradation('Power', features['Power'].median, loadMedian);

    // Stage 4E.1a.1 Evidence Fusion:
    // 1. Preserve valid online sensor observations with full weight (`OnlineSensor`).
    // 2. Correct an active online sensor ONLY when explicitly flagged faulty/drifted (`InspectionRecalibrated`), at partial weight.
    // 3. Recover missing/dropped channels using calibrated readings at partial weight (`InspectionRecovered`), while retaining any non-faulty historical online observations from the window.
    // 4. Pool all inspection-originating estimates (direct wear + recovered/recalibrated channels) under a single inspection provenance ID so a single inspection event is never counted as multiple independent confirmations.
    const degradationChannels: Array<{ name: 'Vibration' | 'Temperature' | 'Stress' | 'Power'; baseWeight: number; onlineD: number }> = [
      { name: 'Vibration', baseWeight: 0.4, onlineD: onlineVibD },
      { name: 'Temperature', baseWeight: 0.3, onlineD: onlineTempD },
      { name: 'Stress', baseWeight: 0.2, onlineD: onlineStressD },
      { name: 'Power', baseWeight: 0.1, onlineD: onlinePowerD }
    ];

    const independentOnlineEstimates: Array<{ name: string; d: number; weight: number; sourceId: string }> = [];
    const inspectionSubEstimates: Array<{ name: string; d: number; weight: number }> = [];
    const displayChannelDegradation: Record<string, number> = {
      Vibration: onlineVibD,
      Temperature: onlineTempD,
      Stress: onlineStressD,
      Power: onlinePowerD
    };

    const inspLoadRef = calibratedByInspection['Load'] ?? loadMedian;

    for (const ch of degradationChannels) {
      const prov = channelProvenance[ch.name];
      if (prov === 'OnlineSensor') {
        // Full-coverage online channels keep their full weight. Sparse non-faulty history
        // retained after a failed verification is weighted by window coverage only.
        const onlineCount = features[ch.name].values.length;
        const fullCoverage = features[ch.name].missingCount <= effectiveWindow / 2 && onlineCount > 0;
        const histLoad = getObservedDaysLoadMedian(features[ch.name].observedDays);
        const histOnlineD = computeSensorDegradation(ch.name, features[ch.name].median, histLoad);
        independentOnlineEstimates.push({
          name: fullCoverage ? ch.name : `${ch.name} (OnlineHistory)`,
          d: fullCoverage ? ch.onlineD : histOnlineD,
          weight: fullCoverage ? ch.baseWeight : ch.baseWeight * (onlineCount / effectiveWindow),
          sourceId: `sensor:${ch.name}`
        });
        displayChannelDegradation[ch.name] = fullCoverage ? ch.onlineD : histOnlineD;
      } else if (prov === 'InspectionRecalibrated' && latestInspection) {
        // Explicitly faulty/drifted online channel: blend with inspection calibration at partial weight
        const rf = latestInspection.recencyFactor;
        const recalVal = features[ch.name].median * (1 - rf) + calibratedByInspection[ch.name] * rf;
        const recalLoad = loadMedian * (1 - rf) + inspLoadRef * rf;
        const recalD = computeSensorDegradation(ch.name, recalVal, recalLoad);
        const partialWeight = 0.5 * ch.baseWeight * rf;
        inspectionSubEstimates.push({
          name: `${ch.name} (Recalibrated)`,
          d: recalD,
          weight: partialWeight
        });
        displayChannelDegradation[ch.name] = recalD;
      } else if (prov === 'InspectionRecovered' && latestInspection) {
        const rf = latestInspection.recencyFactor;
        const calD = computeSensorDegradation(ch.name, calibratedByInspection[ch.name], inspLoadRef);
        const partialWeight = 0.5 * ch.baseWeight * rf;
        inspectionSubEstimates.push({
          name: `${ch.name} (Recovered)`,
          d: calD,
          weight: partialWeight
        });

        // If the dropped sensor still has valid non-faulty online observations earlier in the window,
        // keep those historical online observations represented proportionally to their window coverage
        const onlineCount = features[ch.name].values.length;
        if (onlineCount > 0 && !faultyByInspection.has(ch.name)) {
          const histLoad = getObservedDaysLoadMedian(features[ch.name].observedDays);
          const histOnlineD = computeSensorDegradation(ch.name, features[ch.name].median, histLoad);
          const onlineCoverageRatio = onlineCount / effectiveWindow;
          independentOnlineEstimates.push({
            name: `${ch.name} (OnlineHistory)`,
            d: histOnlineD,
            weight: ch.baseWeight * onlineCoverageRatio,
            sourceId: `sensor:${ch.name}`
          });
          displayChannelDegradation[ch.name] = histOnlineD * (1 - rf) + calD * rf;
        } else {
          displayChannelDegradation[ch.name] = calD;
        }
      }
    }

    // Incorporate direct physical inspection observation (`observedWearIndex`)
    let fusedInspectionWear: number | null = null;
    if (latestInspection) {
      const rawInspVal = latestInspResult?.physicalObservation?.observedWearIndex
        ?? (typeof latestInspection.evidence.value === 'number'
            ? latestInspection.evidence.value
            : parseFloat(String(latestInspection.evidence.value)));

      if (typeof rawInspVal === 'number' && !isNaN(rawInspVal)) {
        fusedInspectionWear = Math.max(0, Math.min(1, rawInspVal));
        const conf = latestInspResult?.measurementConfidence
          ?? latestInspection.evidence.provenance?.measurementConfidence
          ?? (latestInspection.evidence.quality === 'High' ? 'High' : latestInspection.evidence.quality === 'Medium' ? 'Moderate' : 'Low');
        const baseInspWeight = conf === 'High' ? 0.40 : conf === 'Moderate' ? 0.28 : 0.18;
        const inspDirectWeight = baseInspWeight * latestInspection.recencyFactor;
        inspectionSubEstimates.push({
          name: 'InspectionWear',
          d: fusedInspectionWear,
          weight: inspDirectWeight
        });
      }
    }

    // Pool all correlated sub-estimates from the same inspection into at most ONE independent Inspection source
    const independentSources: Array<{ name: string; d: number; weight: number; sourceId: string }> = [
      ...independentOnlineEstimates
    ];

    let internalInspectionVariance = 0;
    let pooledInspectionD: number | null = null;

    if (latestInspection && inspectionSubEstimates.length > 0) {
      const rawInspWeightSum = inspectionSubEstimates.reduce((s, e) => s + e.weight, 0);
      if (rawInspWeightSum > 0) {
        pooledInspectionD = inspectionSubEstimates.reduce((s, e) => s + e.d * e.weight, 0) / rawInspWeightSum;
        internalInspectionVariance = inspectionSubEstimates.reduce(
          (s, e) => s + (e.weight / rawInspWeightSum) * Math.pow(e.d - pooledInspectionD!, 2),
          0
        );
        // Cap total weight of the single inspection event so multiple records from the same inspection do not inflate weight
        const conf = latestInspResult?.measurementConfidence
          ?? latestInspection.evidence.provenance?.measurementConfidence
          ?? 'High';
        const maxSingleInspectionWeight = (conf === 'High' ? 0.55 : conf === 'Moderate' ? 0.42 : 0.28) * latestInspection.recencyFactor;
        const pooledInspectionWeight = Math.min(maxSingleInspectionWeight, rawInspWeightSum);

        independentSources.push({
          name: 'InspectionComposite',
          d: pooledInspectionD,
          weight: pooledInspectionWeight,
          sourceId: `inspection:${latestInspection.evidence.id}`
        });
      }
    }

    const independentSourceCount = independentSources.length;
    const totalWeight = independentSources.reduce((sum, e) => sum + e.weight, 0);
    let estD = 0;
    if (totalWeight > 0) {
      estD = independentSources.reduce((sum, e) => sum + (e.d * e.weight), 0) / totalWeight;
    }
    estD = Math.max(0, Math.min(1, estD));

    // Calculate cross-source disagreement variance across independent sources
    const weightedSourceVariance = totalWeight > 0
      ? independentSources.reduce((sum, e) => sum + (e.weight / totalWeight) * Math.pow(e.d - estD, 2), 0)
      : 0;

    // Also compute equal-modality variance between the online telemetry consensus and the pooled inspection estimate
    // so a lower-weight conflicting inspection is not masked by weight asymmetry (4 * w1 * w2 < 1)
    let crossModalityVariance = 0;
    if (independentOnlineEstimates.length > 0 && pooledInspectionD !== null) {
      const onlineWeightSum = independentOnlineEstimates.reduce((s, e) => s + e.weight, 0);
      if (onlineWeightSum > 0) {
        const onlineConsensusD = independentOnlineEstimates.reduce((s, e) => s + e.d * e.weight, 0) / onlineWeightSum;
        crossModalityVariance = 0.25 * Math.pow(onlineConsensusD - pooledInspectionD, 2);
      }
    }

    const variance = Math.max(weightedSourceVariance, crossModalityVariance, internalInspectionVariance);

    // Recalibrated disagreement classification on [0, 1] scale (<0.015 Strong, <0.040 Moderate, <0.075 Weak, >=0.075 Conflicting)
    let evidenceAgreement = classifyEvidenceAgreement(variance, independentSourceCount);

    // When 3 or more degradation sensors are unverified and dropped on current decision day with no inspection:
    // - Cannot be Strong
    // - If each dropped sensor only has a single Day 0 baseline sample (maxOnlineSamples <= 1), single-sample readout noise
    //   normalized across a 2-day load window is indeterminate ('Moderate') rather than multi-day sensor conflict
    const maxDegradationOnlineSamples = Math.max(
      features['Vibration'].values.length,
      features['Temperature'].values.length,
      features['Stress'].values.length,
      features['Power'].values.length
    );
    if (unverifiedDroppedOnCurrentDay.length >= 3) {
      if (evidenceAgreement === 'Strong') {
        evidenceAgreement = 'Moderate';
      } else if (!latestInspection && maxDegradationOnlineSamples <= 1) {
        evidenceAgreement = 'Moderate';
      }
    }

    const contradictionResolved = Boolean(
      latestInspResult?.anomalyConfirmation?.contradictionResolved ??
      latestInspection?.evidence.provenance?.contradictionResolved
    );
    const unresolvedContradiction = Boolean(latestInspection) && !contradictionResolved;

    // Stage 4E.1a.2: pooled dilution must not present an unresolved contradiction as Strong or Moderate.
    if (unresolvedContradiction && (evidenceAgreement === 'Strong' || evidenceAgreement === 'Moderate')) {
      evidenceAgreement = 'Weak';
    }

    // Signals
    const primarySignals: string[] = [];
    const supportingSignals: string[] = [];
    const neutralSignals: string[] = [];
    const conflictingSignals: string[] = [];

    if (features['Vibration'].trend > 0.1) primarySignals.push('Sustained vibration increase');
    if (features['Temperature'].trend > 0.5) supportingSignals.push('Sustained temperature increase');
    if (features['Power'].trend < -1) supportingSignals.push('Declining power efficiency');
    
    if (isHighLoad) neutralSignals.push('Asset operating under high load regime');
    if (isLowLoad) neutralSignals.push('Asset operating under low load regime');
    
    if (effectiveWindow >= 3 && estD > 0.3 && features['Vibration'].trend < -0.05 && !contradictionResolved) {
      conflictingSignals.push('Vibration not increasing despite estimated degradation');
    }

    if (latestInspection) {
      const physicalStatus = latestInspResult?.anomalyConfirmation?.physicalConditionStatus
        ?? latestInspResult?.physicalObservation?.observedConditionBand
        ?? latestInspection.evidence.provenance?.physicalConditionStatus;
      const anomalyDetected = latestInspResult?.anomalyConfirmation?.anomalyDetected
        ?? latestInspection.evidence.provenance?.anomalyDetected;

      if (evidenceAgreement === 'Conflicting' || (!contradictionResolved && variance >= DISAGREEMENT_VARIANCE_THRESHOLDS.moderateMax)) {
        conflictingSignals.push('Field inspection measurement conflicts with sensor telemetry');
      } else if (physicalStatus === 'Early degradation') {
        supportingSignals.push('Field inspection observed early physical degradation');
      } else if (anomalyDetected === true) {
        primarySignals.push('Field inspection confirmed physical degradation anomaly');
      } else if (anomalyDetected === false) {
        supportingSignals.push('Field inspection verified normal physical condition');
      }
    }
    
    // Stage 4E.1a.1 Single-Pass Confidence & Uncertainty Range Handling:
    // - Preserve HIGH_CONFIDENCE_UNCERTAINTY_FLOOR (0.08)
    // - Apply uncertainty narrowing at most once
    // - Widen uncertainty when inspection conflicts with existing observations
    let confidenceLevel: EstimatedAssetState['confidenceLevel'] = 'Low';
    let baseRangeWidth = 0.20;

    const vibOnlineRecent = features['Vibration'].missingCount < 2 && features['Vibration'].recentDay === currentDay;
    const vibVerifiedOrRecent = vibOnlineRecent || verifiedByInspection.has('Vibration');

    if (!latestInspection) {
      if (evidenceAgreement === 'Strong' && vibOnlineRecent) {
        confidenceLevel = 'High';
        baseRangeWidth = HIGH_CONFIDENCE_UNCERTAINTY_FLOOR;
      } else if ((evidenceAgreement === 'Moderate' || evidenceAgreement === 'Strong') && totalWeight > 0.5) {
        confidenceLevel = 'Moderate';
        baseRangeWidth = 0.14;
      } else if (evidenceAgreement === 'Conflicting') {
        confidenceLevel = 'Low';
        baseRangeWidth = 0.30;
        informationGaps.push('Conflicting signals between main sensors.');
      }
    } else {
      const inspUnc: number =
        latestInspResult?.physicalObservation?.inspectionUncertainty ??
        latestInspection.evidence.provenance?.inspectionUncertainty ??
        0.08;

      // Determine pre-inspection baseline width from online sensor telemetry
      const onlineAlreadyHighConfidence =
        independentOnlineEstimates.length >= 3 &&
        vibOnlineRecent &&
        evidenceAgreement === 'Strong';
      const sensorBaseWidth = onlineAlreadyHighConfidence
        ? HIGH_CONFIDENCE_UNCERTAINTY_FLOOR
        : (evidenceAgreement === 'Conflicting' ? 0.30 : evidenceAgreement === 'Weak' ? 0.22 : 0.14);

      if (evidenceAgreement === 'Conflicting' || evidenceAgreement === 'Weak' || unresolvedContradiction) {
        // Conflicting, weak, or unresolved inspection disagreement widens uncertainty rather than narrowing it.
        // An unresolved contradiction keeps at least the 0.30 disagreement width.
        const spreadPenalty = Math.sqrt(variance) * 0.45;
        baseRangeWidth = Math.min(0.45, Math.max(sensorBaseWidth, inspUnc + spreadPenalty));
        if (unresolvedContradiction) {
          baseRangeWidth = Math.max(baseRangeWidth, 0.30);
        }
        confidenceLevel = 'Low';
        if (evidenceAgreement === 'Conflicting') {
          informationGaps.push('Conflicting signals between main sensors.');
        }
      } else {
        // Single-pass uncertainty narrowing bounded below by HIGH_CONFIDENCE_UNCERTAINTY_FLOOR (0.08)
        if (sensorBaseWidth <= HIGH_CONFIDENCE_UNCERTAINTY_FLOOR) {
          // Already at high-confidence floor: redundant inspection does not narrow below 0.08
          baseRangeWidth = HIGH_CONFIDENCE_UNCERTAINTY_FLOOR;
        } else {
          const targetWidth = Math.max(HIGH_CONFIDENCE_UNCERTAINTY_FLOOR, inspUnc);
          const blendFactor = 0.5 * latestInspection.recencyFactor;
          baseRangeWidth = Math.max(
            HIGH_CONFIDENCE_UNCERTAINTY_FLOOR,
            sensorBaseWidth * (1 - blendFactor) + targetWidth * blendFactor
          );
        }

        if (
          evidenceAgreement === 'Strong' &&
          independentSourceCount >= 2 &&
          vibVerifiedOrRecent &&
          baseRangeWidth <= 0.115 &&
          totalWeight >= 0.65
        ) {
          confidenceLevel = 'High';
        } else if (
          (evidenceAgreement === 'Strong' || evidenceAgreement === 'Moderate') &&
          baseRangeWidth <= 0.18 &&
          totalWeight >= 0.40
        ) {
          confidenceLevel = 'Moderate';
        } else {
          confidenceLevel = 'Low';
        }
      }
    }

    const range = {
      lowerBound: Math.max(0, estD - baseRangeWidth / 2),
      upperBound: Math.min(1, estD + baseRangeWidth / 2)
    };

    // State Classification
    let condition = 'Healthy';
    if (estD >= 0.85) condition = 'Critical';
    else if (estD >= 0.65) condition = 'Severe degradation';
    else if (estD >= 0.40) condition = 'Moderate degradation';
    else if (estD >= 0.20) condition = 'Early degradation';
    
    const explanation = latestInspection
      ? `Estimated degradation at ${condition} based on ${evidenceAgreement.toLowerCase()} agreement across ${independentSourceCount} independent evidence source(s) including field inspection (${latestInspection.evidence.timestamp}).`
      : `Estimated degradation at ${condition} based on ${evidenceAgreement.toLowerCase()} evidence agreement.`;

    const stateIndicators: Record<string, string | number> = {
      'Est. Vib': (features['Vibration'].recentDay === currentDay || verifiedByInspection.has('Vibration'))
        ? displayChannelDegradation['Vibration'].toFixed(2)
        : 'NaN',
      'Est. Temp': (features['Temperature'].recentDay === currentDay || verifiedByInspection.has('Temperature'))
        ? displayChannelDegradation['Temperature'].toFixed(2)
        : 'NaN'
    };
    if (fusedInspectionWear !== null) {
      stateIndicators['Inspection Wear'] = fusedInspectionWear.toFixed(2);
    }

    return {
      assetId,
      timestamp: `Day ${currentDay}`,
      condition,
      health: (estD * 100).toFixed(1) + '% Degraded',
      stateIndicators,
      confidence: confidenceLevel === 'High' ? 0.9 : confidenceLevel === 'Moderate' ? 0.7 : 0.4,
      evidenceReferences: allWindowReferences,
      stateExplanation: explanation,
      estimatedDegradation: estD,
      range,
      confidenceLevel,
      evidenceAgreement,
      informationGaps,
      trends: { primarySignals, supportingSignals, neutralSignals, conflictingSignals },
      source: 'Aegis State Estimator',
      estimatorVersion: 'baseline-v0.1',
      channelProvenance,
      independentSourceCount
    };
  }
}
