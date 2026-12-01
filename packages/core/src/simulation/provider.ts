import { DataProvider } from '../domain/provider';
import { Asset, AssetState, Decision, EngineerFeedback, EpistemicState, EstimatedAssetState, Evidence, FutureStatePrediction, Mission, Outcome, Prediction, ReasoningState, Recommendation } from '../domain/models';
import { DecisionRecord, DecisionSituation, InformationRequest } from '../domain/decision';
import { EvaluationRun } from '../domain/evaluation';
import { GroundTruth } from './models';
import { SimulationEngine } from './engine';
import { StateEstimator } from '../estimation/estimator';
import { PredictionEngine } from '../prediction/engine';
import { DecisionEngine } from '../decision/engine';
import { mockMissionContext, mockDecisions, mockEpistemicState, mockReasoningState } from '../data';
import { MissionModel, DecisionAlternative } from '../domain/decision';
import { Intervention } from '../domain/intervention';
import { OutcomeEngine } from '../evaluation/outcomeEngine';
import { OutcomeRecord } from '../domain/outcome';

export class SimulationDataProvider implements DataProvider {
  private engine: SimulationEngine;
  private estimator: StateEstimator;
  private predictor: PredictionEngine;
  private decisionEngine: DecisionEngine;
  private predictionHistory: FutureStatePrediction[] = [];
  private decisionRecords: DecisionRecord[] = [];
  private infoRequests: InformationRequest[] = [];
  private evaluationRuns: EvaluationRun[] = [];
  private interventions: Intervention[] = [];
  private outcomeEngine = new OutcomeEngine();
  private outcomeRecords: OutcomeRecord[] = [];

  constructor(engine: SimulationEngine) {
    this.engine = engine;
    this.estimator = new StateEstimator();
    this.predictor = new PredictionEngine();
    this.decisionEngine = new DecisionEngine();
  }

  private mapDecisionRecordToDecision(record: DecisionRecord): Decision {
    const selectedAltId = record.humanDecision.selectedAlternativeId;
    const selectedAlt = record.situationSnapshot.availableAlternatives.find(a => a.id === selectedAltId);
    const leadingAltId = record.situationSnapshot.leadingAlternativeId;
    
    return {
      id: record.recordId,
      missionId: record.situationSnapshot.mission.name,
      assetId: record.situationSnapshot.assetId,
      status: record.humanDecision.decisionStatus,
      priority: record.situationSnapshot.urgency,
      alternatives: record.situationSnapshot.availableAlternatives,
      decisionWindow: record.situationSnapshot.timeAvailableDays,
      createdAt: record.timestamp,
      updatedAt: record.timestamp,
      title: `Decision at Day ${record.simulationDay}`,
      asset: record.situationSnapshot.assetId,
      missionContext: record.situationSnapshot.mission.description,
      missionImpact: record.situationSnapshot.mission.name,
      whyRequiresAttention: record.humanDecision.reason,
      priorityDrivers: [],
      attentionBucket: 'Completed',
      state: record.situationSnapshot.currentEstimatedState.condition,
      decisionWindowHours: record.situationSnapshot.timeAvailableDays * 24,
      evidence: [],
      informationGaps: record.situationSnapshot.informationGaps,
      reasoningTimeline: [],
      engineerDecision: {
        decisionId: record.recordId,
        userId: record.humanDecision.decisionMaker,
        action: selectedAlt ? selectedAlt.name : 'Unknown',
        explanation: record.humanDecision.reason,
        observations: [],
        timestamp: record.timestamp,
        engineerName: record.humanDecision.decisionMaker,
        reasonCategory: record.humanDecision.differedFromAegis ? 'Differed from Aegis' : 'Aligned with Aegis',
        reasonText: record.humanDecision.reason
      },
      review: {
        leadingAlternative: leadingAltId,
        selectedAlternative: selectedAltId,
        differedFromAegis: record.humanDecision.differedFromAegis
      }
    };
  }

  async getMissions(): Promise<Mission[]> {
    return [mockMissionContext as any];
  }

  async getMission(id: string): Promise<Mission | null> {
    if (id === 'mission-1') return mockMissionContext as any;
    return null;
  }

  async getAssets(): Promise<Asset[]> {
    const asset = await this.getAsset('ast-sim-001');
    return asset ? [asset] : [];
  }

  async getAsset(id: string): Promise<Asset | null> {
    const simState = this.engine.getState();
    const day = simState.day;
    
    // Find latest observations array
    const latestDailyObs = (simState.observations && simState.observations.length > 0)
      ? (simState.observations[day] || simState.observations[simState.observations.length - 1] || [])
      : [];
    
    const gt = (simState.groundTruth && simState.groundTruth.length > 0)
      ? (simState.groundTruth[day] || simState.groundTruth[simState.groundTruth.length - 1])
      : null;

    const degradation = gt?.degradation ?? 0.05;
    
    let currentState: 'Healthy' | 'Stable' | 'Changing' | 'Degrading' | 'Critical' = 'Stable';
    if (degradation > 0.8) {
      currentState = 'Critical';
    } else if (degradation > 0.4) {
      currentState = 'Degrading';
    } else if (degradation > 0.15) {
      currentState = 'Changing';
    } else {
      currentState = 'Stable';
    }

    const stateConfidence = Math.max(60, Math.min(96, Math.round(92 - degradation * 25)));
    const stateExplanation = `Simulated asset is operating at Day ${day} with estimated structural degradation of ${(degradation * 100).toFixed(1)}%. Current operational regime is ${gt?.regime || 'Normal'} with active telemetry streams.`;

    // Map latest sensor observations into evidence summary
    const evidenceSummary = latestDailyObs.map((obs, idx) => ({
      id: `ev-sim-${obs.type || 'sensor'}-${idx}`,
      name: `${(obs.type || 'sensor').charAt(0).toUpperCase() + (obs.type || 'sensor').slice(1)} Telemetry`,
      value: obs.value !== null && obs.value !== undefined ? `${obs.value.toFixed(2)} ${obs.unit || ''}`.trim() : 'Signal Dropout',
      trend: ((obs.value ?? 0) > 40 ? 'up' : 'stable') as 'up' | 'down' | 'stable',
      relevance: `Primary sensor measurement for asset integrity at day ${day}.`,
      dataQuality: (obs.availability === 'Available' ? 'High' : 'Limited') as 'High' | 'Medium' | 'Low' | 'Limited',
      lastUpdate: new Date().toISOString()
    }));

    if (evidenceSummary.length === 0) {
      evidenceSummary.push(
        {
          id: 'ev-sim-vib',
          name: 'Bearing Radial Vibration',
          value: '0.48 mm/s',
          trend: 'stable',
          relevance: 'Baseline radial vibration measurement from turbine generator bearing.',
          dataQuality: 'High',
          lastUpdate: new Date().toISOString()
        },
        {
          id: 'ev-sim-temp',
          name: 'Core Operating Temperature',
          value: '71.2 °C',
          trend: 'stable',
          relevance: 'Thermal telemetry within standard operating boundaries.',
          dataQuality: 'High',
          lastUpdate: new Date().toISOString()
        },
        {
          id: 'ev-sim-load',
          name: 'Active Mechanical Load',
          value: `${simState.config?.baseLoad ?? 75}%`,
          trend: 'stable',
          relevance: 'Operational dispatch demand on turbine rotor.',
          dataQuality: 'High',
          lastUpdate: new Date().toISOString()
        }
      );
    }

    // Map simulation events to chronological history
    const history = (simState.events || []).map((evt, idx) => ({
      id: `sim-hist-${idx}`,
      date: new Date(Date.now() - Math.max(0, (day - evt.day)) * 86400000).toISOString(),
      type: ((evt.type as string) === 'intervention' ? 'Maintenance' : (evt.type as string) === 'failure' ? 'Failure' : 'Observation') as 'Maintenance' | 'Inspection' | 'Observation' | 'Decision' | 'Failure',
      title: `Day ${evt.day}: ${evt.message}`,
      description: `Telemetry event logged on simulation day ${evt.day} (${evt.type})`
    }));

    if (history.length === 0) {
      history.push({
        id: 'sim-init',
        date: new Date().toISOString(),
        type: 'Observation',
        title: 'Simulation Initialized',
        description: `Run ${simState.config?.runId || 'RUN-0001'} initialized under scenario ${simState.config?.scenarioId || 'TURBINE-BEARING-001'}.`
      });
    }

    const openDecisionIds = this.decisionRecords.map(r => r.recordId);
    if (openDecisionIds.length === 0) {
      openDecisionIds.push('dec-sim-001');
    }

    return {
      id: id || 'ast-sim-001',
      name: 'Wind Turbine A (Simulation Asset)',
      type: 'Wind Turbine',
      location: 'Offshore Alpha Array / Sector 4',
      status: 'Active',
      missionId: 'mission-1',
      metadata: {},
      currentState,
      stateConfidence,
      stateExplanation,
      missionContext: {
        role: 'Baseload offshore power generation supporting continuous grid demand.',
        impact: 'High'
      },
      openDecisionIds,
      evidenceSummary,
      informationGaps: [
        {
          id: 'gap-sim-1',
          description: 'Subsurface bearing raceway spalling and crack depth',
          expectedValue: 'High',
          valueReasoning: 'Ultrasonic inspection would determine whether degradation is surface micro-pitting or deep fatigue.'
        }
      ],
      history
    };
  }

  async getAssetStates(assetId: string): Promise<AssetState[]> {
    const state = await this.getLatestAssetState(assetId);
    return state ? [state] : [];
  }

  async getLatestAssetState(assetId: string): Promise<AssetState | null> {
    const simState = this.engine.getState();
    if (simState.day === 0 || !simState.observations || simState.observations.length === 0) return null;
    
    const allEvidence = await this.getEvidence(assetId);
    const estimatedState = this.estimator.estimateState(assetId, simState.day - 1, allEvidence);
    return estimatedState;
  }

  async getDecisions(): Promise<Decision[]> {
    return this.decisionRecords.map(r => this.mapDecisionRecordToDecision(r)).reverse();
  }

  async getDecision(id: string): Promise<Decision | null> {
    const record = this.decisionRecords.find(r => r.recordId === id);
    return record ? this.mapDecisionRecordToDecision(record) : null;
  }

  async getEvidence(assetId: string): Promise<Evidence[]> {
    const simState = this.engine.getState();
    const allEvidence: Evidence[] = [];
    
    (simState.observations || []).forEach((dailyObs, i) => {
      (dailyObs || []).forEach(obs => {
        allEvidence.push({
          id: `${obs.id}-${i}`,
          assetId,
          type: 'Sensor',
          source: obs.type,
          value: obs.value !== null && obs.value !== undefined ? obs.value.toFixed(2) : 'N/A',
          unit: obs.unit,
          timestamp: obs.timestamp,
          quality: obs.quality,
          relevance: 'High',
          status: obs.availability === 'Available' ? 'active' : 'archived',
          provenance: { source: 'SimulationEngine', evidenceCategory: 'Sensor' },
          title: `${obs.type} Reading`
        });
      });
    });

    (simState.inspectionResults || []).forEach((insp) => {
      if (!assetId || insp.assetId === assetId) {
        allEvidence.push({
          id: `ev-${insp.inspectionId}`,
          assetId: insp.assetId || assetId,
          type: 'Inspection',
          source: 'Field Inspection',
          value: insp.physicalObservation.observedWearIndex.toFixed(4),
          unit: 'wear_index',
          timestamp: insp.timestamp,
          quality: insp.measurementConfidence === 'High' ? 'High' : insp.measurementConfidence === 'Moderate' ? 'Medium' : 'Low',
          relevance: 'High',
          status: 'active',
          provenance: {
            source: 'FieldInspection',
            evidenceCategory: 'Inspection',
            inspectionId: insp.inspectionId,
            interventionId: insp.interventionId,
            sourceDecisionId: insp.sourceDecisionId,
            completedDay: insp.completedDay,
            validityWindowDays: insp.validityWindowDays,
            inspectionQuality: insp.inspectionQuality ?? 'Standard',
            measurementConfidence: insp.measurementConfidence,
            verifiedSensors: insp.sensorVerifications.filter(v => v.verifiedWorking).map(v => v.sensorType),
            faultySensors: insp.sensorVerifications.filter(v => v.faultyOrDrifted).map(v => v.sensorType),
            sensorVerifications: insp.sensorVerifications,
            inspectionUncertainty: insp.physicalObservation.inspectionUncertainty,
            anomalyDetected: insp.anomalyConfirmation.anomalyDetected,
            physicalConditionStatus: insp.anomalyConfirmation.physicalConditionStatus ?? insp.physicalObservation.observedConditionBand,
            contradictionResolved: insp.anomalyConfirmation.contradictionResolved,
            sensorDriftDetected: insp.anomalyConfirmation.sensorDriftDetected,
            inspectionResult: insp
          },
          title: `Field Inspection Report (${insp.timestamp})`,
          description: insp.anomalyConfirmation.findingsSummary
        });
      }
    });
    
    return allEvidence.reverse();
  }

  async getPredictions(assetId: string): Promise<Prediction[]> { return []; }

  async getFutureStatePredictions(assetId: string): Promise<FutureStatePrediction[]> {
    const simState = this.engine.getState();
    if (simState.day === 0) return [];
    
    this.predictionHistory = [];
    const allEvidence = await this.getEvidence(assetId);
    const stateHistory: EstimatedAssetState[] = [];
    
    for (let d = 1; d <= simState.day; d++) {
      const dayEvidence = allEvidence.filter(e => {
        const match = e.timestamp.match(/Day (\d+)/);
        if (match) {
           return parseInt(match[1], 10) <= d;
        }
        return false;
      });
      const dayState = this.estimator.estimateState(assetId, d - 1, dayEvidence);
      stateHistory.push(dayState);
      
      if (d === simState.day || d % 5 === 0) {
          const prediction = this.predictor.predictState(assetId, d - 1, dayState, [...stateHistory], dayEvidence);
          this.predictionHistory.push(prediction);
      }
    }
    return this.predictionHistory.reverse();
  }

  async getRecommendations(decisionId: string): Promise<Recommendation[]> { return []; }
  async getOutcomes(decisionId: string): Promise<Outcome[]> { return []; }
  async getFeedback(decisionId: string): Promise<EngineerFeedback[]> { return []; }
  async getEpistemicState(decisionId: string): Promise<EpistemicState | null> { return mockEpistemicState as any; }
  async getReasoningState(decisionId: string): Promise<ReasoningState | null> { return mockReasoningState as any; }

  async getDecisionSituation(assetId: string): Promise<DecisionSituation | null> {
    const state = await this.getLatestAssetState(assetId);
    if (!state) return null;
    const preds = await this.getFutureStatePredictions(assetId);
    if (!preds || preds.length === 0) return null;
    
    const mission: MissionModel = {
      name: 'Safe Operations',
      description: 'Maintain safe operation while preserving continuity.',
      objectives: {
        safety: { name: 'Safety', description: '', priority: 5 },
        continuity: { name: 'Continuity', description: '', priority: 3 },
        cost: { name: 'Cost', description: '', priority: 2 }
      }
    };
    
    const alternatives: DecisionAlternative[] = [
      {
        id: 'alt-monitor', name: 'Continue Monitoring', description: 'No immediate action.',
        actionType: 'Monitor', estimatedCost: 'Low', estimatedDowntime: 0,
        safetyImpact: 'Low', continuityImpact: 'Minimal Disruption', lifecycleImpact: 'None',
        informationImpact: 'Low', reversibility: 'High', timeRequirementDays: 0,
        prerequisites: [], predictedOutcomes: [], uncertainties: [], assumptions: []
      },
      {
        id: 'alt-inspect', name: 'Schedule Inspection', description: 'Physical inspection to gather data.',
        actionType: 'Information Gathering', estimatedCost: 'Moderate', estimatedDowntime: 8,
        safetyImpact: 'Moderate', continuityImpact: 'Moderate Disruption', lifecycleImpact: 'None',
        informationImpact: 'High', reversibility: 'High', timeRequirementDays: 2,
        prerequisites: [], predictedOutcomes: [], uncertainties: [], assumptions: []
      },
      {
        id: 'alt-maint', name: 'Perform Maintenance', description: 'Immediate corrective maintenance.',
        actionType: 'Physical Intervention', estimatedCost: 'High', estimatedDowntime: 48,
        safetyImpact: 'High', continuityImpact: 'High Disruption', lifecycleImpact: 'Positive',
        informationImpact: 'Low', reversibility: 'Low', timeRequirementDays: 5,
        prerequisites: [], predictedOutcomes: [], uncertainties: [], assumptions: []
      }
    ];
    
    const currentDay = this.engine.getState().day;
    return this.decisionEngine.analyzeSituation(
      'd-sim-001', assetId, currentDay, state as any, preds[0], mission, [], 10, alternatives
    );
  }

  async saveDecisionRecord(record: DecisionRecord): Promise<void> {
    this.decisionRecords.push(record);
  }

  async getOutcomeRecords(assetId: string): Promise<OutcomeRecord[]> {
    // Evaluate any pending outcomes before returning
    const state = this.engine.getState();
    this.decisionRecords.forEach(dr => {
      const existing = this.outcomeRecords.find(o => o.decisionId === dr.recordId);
      if (!existing && state.day - dr.simulationDay >= 20) {
         const intervention = state.activeInterventions.find(i => i.sourceDecisionId === dr.recordId)?.interventionId;
         if (intervention) {
             const outcome = this.outcomeEngine.evaluateInterventionOutcome(intervention, state);
             this.outcomeRecords.push(outcome);
         }
      }
    });
    return this.outcomeRecords;
  }

  async getDecisionRecords(assetId: string): Promise<DecisionRecord[]> {
    return this.decisionRecords.filter(r => r.situationSnapshot.assetId === assetId).reverse();
  }

  async saveInformationRequest(req: InformationRequest): Promise<void> {
    this.infoRequests.push(req);
  }

  async saveIntervention(intervention: Intervention): Promise<void> {
    this.interventions.push(intervention);
    if ((this.engine as any).applyIntervention) {
      (this.engine as any).applyIntervention(intervention);
    }
  }

  async getInterventions(assetId: string): Promise<Intervention[]> {
    const activeStates = (this.engine.getState() as any).activeInterventions || [];
    return this.interventions.filter(i => i.targetAssetId === assetId).map(i => {
      const activeState = activeStates.find((a: any) => a.interventionId === i.interventionId);
      if (activeState) {
        return { ...i, status: activeState.status };
      }
      return i;
    });
  }

  async getGroundTruthHistory(assetId: string): Promise<GroundTruth[]> {
    if (assetId !== 'ast-sim-001') return [];
    return this.engine.getState().groundTruth;
  }
  
  async getEvaluationHistory(assetId: string): Promise<EvaluationRun[]> {
    return this.evaluationRuns.filter(r => r.assetId === assetId);
  }
  
  async saveEvaluationRun(run: EvaluationRun): Promise<void> {
    this.evaluationRuns.push(run);
  }
}
