import { SimulationConfig, GroundTruth, SensorObservation, SimulationState, OperatingRegime, SimulationEvent, SimulationInterventionState, OperationalDirective, defaultSimulationConfig } from './models';
import { Intervention } from '../domain/intervention';
import { InspectionResult, SensorVerificationRecord } from '../domain/models';

// Simple deterministic PRNG
class PRNG {
  private seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  // Returns the current internal seed so a deterministic stream can be
  // checkpointed and restored without replaying prior draws.
  public getSeed(): number {
    return this.seed;
  }
  // returns float between 0 and 1
  next(): number {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
  // normal distribution approximation (Box-Muller)
  nextGaussian(): number {
    let u = 0, v = 0;
    while(u === 0) u = this.next();
    while(v === 0) v = this.next();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }
}

/**
 * Full engine checkpoint. Contains evaluation-only GroundTruth and therefore
 * must never be returned to operational clients or persisted in an
 * operator-facing query payload.
 */
export interface SimulationSnapshot {
  state: SimulationState;
  prngSeed: number;
  inspectionPrngSeed: number;
}

export class SimulationEngine {
  private state: SimulationState;
  private prng: PRNG;
  private inspectionPrng: PRNG;
  
  // Constants for models
  private L_nom = 75; // Nominal load %
  
  constructor(config?: Partial<SimulationConfig>, options?: { skipInitialStep?: boolean }) {
    const mergedConfig: SimulationConfig = {
      ...defaultSimulationConfig,
      ...(config || {}),
      noiseLevels: {
        ...defaultSimulationConfig.noiseLevels,
        ...(config?.noiseLevels || {})
      }
    };
    const baseSeed = mergedConfig.seed ?? 12345;
    this.prng = new PRNG(baseSeed);
    // Dedicated inspection PRNG stream so enabling closedLoopInspection never alters main simulation PRNG trajectory
    this.inspectionPrng = new PRNG(((baseSeed * 31) + 7919) % 233280 || 13579);
    this.state = {
      day: 0,
      config: mergedConfig,
      groundTruth: [],
      observations: [],
      inspectionResults: [],
      events: [{ day: 0, message: 'Simulation initialized.', type: 'info' }],
      activeInterventions: [],
      operationalDirectives: [],
      isPaused: true
    };
    
    if (!options?.skipInitialStep) {
      this.step(); // Generate day 0
    }
  }

  public getState(): SimulationState {
    return this.state;
  }

  /**
   * Captures the complete deterministic engine state, including PRNG stream
   * positions, so stepping can be paused and resumed exactly.
   * Evaluation-only: includes GroundTruth. Never expose to operational clients.
   */
  public serialize(): SimulationSnapshot {
    return {
      state: JSON.parse(JSON.stringify(this.state)) as SimulationState,
      prngSeed: this.prng.getSeed(),
      inspectionPrngSeed: this.inspectionPrng.getSeed(),
    };
  }

  public static restore(snapshot: SimulationSnapshot): SimulationEngine {
    const engine = Object.create(SimulationEngine.prototype) as SimulationEngine;
    engine.L_nom = 75;
    engine.state = JSON.parse(JSON.stringify(snapshot.state)) as SimulationState;
    engine.prng = new PRNG(snapshot.prngSeed);
    engine.inspectionPrng = new PRNG(snapshot.inspectionPrngSeed);
    return engine;
  }

  public applyIntervention(intervention: Intervention) {
    if (this.state.activeInterventions.find(i => i.interventionId === intervention.interventionId)) {
      return;
    }

    const newIntervention: SimulationInterventionState = {
      interventionId: intervention.interventionId,
      type: intervention.interventionType,
      targetAssetId: intervention.targetAssetId,
      startDay: this.state.day,
      status: 'Applied',
      parameters: intervention.parameters,
      sourceDecisionId: intervention.decisionId
    };

    if (intervention.interventionType === 'Physical Intervention') {
      newIntervention.endDay = this.state.day + 2; 
      this.state.events.push({ eventId: `evt-${this.state.day}-${this.state.events.length}`, day: this.state.day, message: `Maintenance intervention scheduled (Downtime: 2 days).`, type: 'info', eventType: 'MaintenanceScheduled', interventionId: intervention.interventionId, decisionId: intervention.decisionId, assetId: intervention.targetAssetId });
    } else if (intervention.interventionType === 'Information Gathering') {
      newIntervention.endDay = this.state.day + 1; 
      this.state.events.push({ eventId: `evt-${this.state.day}-${this.state.events.length}`, day: this.state.day, message: `Inspection scheduled.`, type: 'info', eventType: 'InspectionScheduled', interventionId: intervention.interventionId, decisionId: intervention.decisionId, assetId: intervention.targetAssetId });
    } else {
      newIntervention.endDay = this.state.day;
      this.state.events.push({ eventId: `evt-${this.state.day}-${this.state.events.length}`, day: this.state.day, message: `Monitoring intervention recorded.`, type: 'info', eventType: 'Monitor', interventionId: intervention.interventionId, decisionId: intervention.decisionId, assetId: intervention.targetAssetId });
    }
    
    this.state.activeInterventions.push(newIntervention);
  }

  /**
   * Applies a persistent operational directive (load curtailment or shutdown).
   * Directives are additive actions that change how the asset is operated; they
   * are distinct from physical maintenance interventions.
   */
  public applyDirective(directive: OperationalDirective) {
    if (!this.state.operationalDirectives) {
      this.state.operationalDirectives = [];
    }
    if (this.state.operationalDirectives.some(d => d.directiveId === directive.directiveId)) {
      return;
    }
    this.state.operationalDirectives.push(directive);
    const message = directive.type === 'shut-down'
      ? `Asset shutdown directive applied from Day ${directive.startDay}.`
      : `Reduced-load directive applied from Day ${directive.startDay}.`;
    this.state.events.push({
      eventId: `evt-${this.state.day}-${this.state.events.length}`,
      day: this.state.day,
      message,
      type: directive.type === 'shut-down' ? 'warning' : 'info',
      eventType: 'Generic',
      decisionId: directive.sourceDecisionId,
    });
  }

  public step() {
    const day = this.state.day;
    const config = this.state.config;
    const noiseLevels = {
      ...defaultSimulationConfig.noiseLevels,
      ...(config?.noiseLevels || {})
    };

    let isMaintenanceDowntime = false;

    this.state.activeInterventions.forEach(inv => {
      if (inv.status === 'Applied') {
        if (inv.type === 'Physical Intervention') {
          if (inv.endDay !== undefined && day <= inv.endDay) {
            isMaintenanceDowntime = true;
          }
        }
      }
    });

    // Persistent operational directives (distinct from maintenance).
    const activeDirectives = (this.state.operationalDirectives || []).filter(
      directive => directive.startDay <= day
    );
    const isShutdown = activeDirectives.some(directive => directive.type === 'shut-down');
    const isReducedLoad = !isShutdown && activeDirectives.some(directive => directive.type === 'reduce-load');
    const isOffline = isMaintenanceDowntime || isShutdown;

    let prevD = day === 0 ? config.initialDegradation : this.state.groundTruth[day - 1].degradation;

    // Process completed interventions before advancing physics
    const completedInspectionsThisStep: SimulationInterventionState[] = [];
    this.state.activeInterventions.forEach(inv => {
      if (inv.status === 'Applied') {
        if (inv.type === 'Physical Intervention' && inv.endDay !== undefined && day > inv.endDay) {
          inv.status = 'Completed';
          prevD = Math.max(config.initialDegradation, prevD - 0.4);
          this.state.events.push({ eventId: `evt-${day}-${this.state.events.length}`, day, message: `Maintenance completed. Asset condition improved.`, type: 'info', eventType: 'MaintenanceCompleted', interventionId: inv.interventionId, decisionId: inv.sourceDecisionId, assetId: inv.targetAssetId });
        } else if (inv.type === 'Information Gathering' && inv.endDay !== undefined && day >= inv.endDay) {
          inv.status = 'Completed';
          completedInspectionsThisStep.push(inv);
          this.state.events.push({ eventId: `evt-${day}-${this.state.events.length}`, day, message: `Inspection completed.`, type: 'info', eventType: 'InspectionCompleted', interventionId: inv.interventionId, decisionId: inv.sourceDecisionId, assetId: inv.targetAssetId });
        } else if (inv.type === 'Monitor') {
          inv.status = 'Completed';
        }
      }
    });
    
    // Determine regime (some random transitions for variability)
    let regime: OperatingRegime = 'Normal';
    const rawRegimeR = this.prng.next();
    if (isOffline) {
      regime = 'Maintenance';
    } else if (day > 0) {
      const prevRegime = this.state.groundTruth[day - 1].regime;
      const r = rawRegimeR;
      if (prevRegime === 'Normal') {
        if (r < 0.05) regime = 'High';
        else if (r < 0.1) regime = 'Low';
      } else if (prevRegime === 'High') {
        if (r < 0.2) regime = 'Normal';
        else regime = 'High';
      } else if (prevRegime === 'Low') {
        if (r < 0.2) regime = 'Normal';
        else regime = 'Low';
      }
    }
    
    // Log regime changes
    if (day > 0 && regime !== this.state.groundTruth[day - 1].regime) {
      this.state.events.push({ day, message: `Load regime changed to ${regime.toLowerCase()}.`, type: 'info' });
    }

    // Base Load for regime
    let regimeBase = config.baseLoad;
    if (config.loadProfile === 'High') {
      regimeBase = 95;
      if (!isOffline) regime = 'High';
    } else {
      if (regime === 'High') regimeBase = 90;
    }
    if (regime === 'Low') regimeBase = 45;
    
    let actualLoad = Math.max(0, Math.min(100, regimeBase + this.prng.nextGaussian() * noiseLevels.load * 5));
    if (isOffline) {
      actualLoad = 0;
    } else if (isReducedLoad) {
      // Curtailment reduces mechanical load (and therefore degradation rate)
      // while the asset remains operational.
      actualLoad = Math.max(0, Math.min(100, actualLoad * 0.6));
    }

    // Calculate new true degradation
    let newD = prevD;
    let currentK = config.k;
    
    // Always call PRNG to keep sequence aligned
    const rawProcessNoise = this.prng.nextGaussian();
    
    if (day > 0 && prevD < 1 && !isOffline) {
      if (config.degradationProfile === 'Accelerating') {
        currentK = config.k * (1 + (day / 100)); // Increases over time
      } else if (config.degradationProfile === 'Sudden') {
        if (config.suddenDegradationDay && day === config.suddenDegradationDay) {
          currentK = config.k + 0.3; // sudden jump
        }
      }
      const loadFactor = Math.pow(actualLoad / this.L_nom, config.p);
      const processNoise = Math.abs(rawProcessNoise * 0.001);
      newD = prevD + currentK * loadFactor + processNoise;
      newD = Math.min(1, newD);
    }
    
    let stage: GroundTruth['stage'] = 'Healthy';
    if (newD >= 0.85) stage = 'Critical';
    else if (newD >= 0.65) stage = 'Severe degradation';
    else if (newD >= 0.40) stage = 'Moderate degradation';
    else if (newD >= 0.20) stage = 'Early degradation';
    
    if (day > 0 && stage !== this.state.groundTruth[day - 1].stage) {
      this.state.events.push({ day, message: `True degradation stage advanced to ${stage}.`, type: 'warning' });
    }

    const isFailed = newD >= 0.90;
    if (isFailed && (day === 0 || !this.state.groundTruth[day - 1].isFailed)) {
      this.state.events.push({ day, message: `Bearing failure condition reached.`, type: 'error' });
    }

    // Physical variables
    let actualSpeed = 1500 + this.prng.nextGaussian() * noiseLevels.speed * 10;
    let actualTemp = 60 + (newD * 30) + ((actualLoad - 70) * 0.5);
    let actualStress = 100 + (actualLoad * 0.8) + (newD * 50);
    let actualPower = actualLoad * 20 - (newD * 100);

    if (isOffline) {
      actualSpeed = 0;
      actualTemp = 25; // ambient
      actualStress = 0;
      actualPower = 0;
    }

    const gt: GroundTruth = {
      day,
      degradation: newD,
      stage,
      load: actualLoad,
      temperature: actualTemp,
      speed: actualSpeed,
      stress: actualStress,
      power: actualPower,
      isFailed,
      regime
    };
    this.state.groundTruth.push(gt);

    // Generate observations
    const timestamp = `Day ${day}`;
    
    // Always call PRNG for all noises
    const nVib = this.prng.nextGaussian();
    const nTemp = this.prng.nextGaussian();
    const nConflictingTemp = this.prng.nextGaussian();
    const nSpeed = this.prng.nextGaussian();
    const nLoad = this.prng.nextGaussian();
    const nStress = this.prng.nextGaussian();
    const nPower = this.prng.nextGaussian();
    
    // Noise specifically for maintenance downtime
    const nMaintVib = this.prng.nextGaussian();
    const nMaintTemp = this.prng.nextGaussian();
    const nMaintSpeed = this.prng.nextGaussian();
    const nMaintStress = this.prng.nextGaussian();

    // Sensor values
    let obsVibration = 1.0 + (5.0 * newD) + (0.05 * (actualLoad - 70)) + nVib * noiseLevels.vibration;
    let obsTemp = actualTemp + nTemp * noiseLevels.temperature;
    
    if (config.conflictingEvidence && day >= 1 && !isOffline) {
       obsTemp = 60 + nConflictingTemp * noiseLevels.temperature;
    }
    
    let obsSpeed = actualSpeed + nSpeed * noiseLevels.speed;
    let obsLoad = actualLoad + nLoad * noiseLevels.load;
    let obsStress = actualStress + nStress * noiseLevels.stress;
    let obsPower = actualPower + nPower * noiseLevels.power;
    
    if (isOffline) {
      obsVibration = Math.abs(nMaintVib * 0.05); // near zero vibration
      obsTemp = 25 + nMaintTemp * 0.5; // ambient temperature
      obsSpeed = Math.abs(nMaintSpeed * 0.1); // zero speed
      obsLoad = 0; // zero load
      obsStress = Math.abs(nMaintStress * 0.5); // near zero stress
      obsPower = 0; // zero power
    }
    
    // Simulate sensor unavailability
    const checkAvailability = (sensorType: string): boolean => {
      if (day === 0) return true;
      if (config.sensorAvailability) {
        const { dropoutProbability, prolongedDropoutDay, prolongedDropoutDuration, targetSensors } = config.sensorAvailability;
        const targets = targetSensors || ['Vibration'];
        if (targets.includes(sensorType)) {
          if (this.prng.next() < dropoutProbability) {
             return false;
          }
          if (prolongedDropoutDay && prolongedDropoutDuration && day >= prolongedDropoutDay && day < prolongedDropoutDay + prolongedDropoutDuration) {
             return false;
          }
        }
        return true;
      }
      if (sensorType === 'Vibration') {
        return this.prng.next() > 0.05;
      }
      return true;
    };

    const isVibAvailable = checkAvailability('Vibration');
    const isTempAvailable = checkAvailability('Temperature');
    const isSpdAvailable = checkAvailability('Speed');
    const isLoadAvailable = checkAvailability('Load');
    const isStrsAvailable = checkAvailability('Stress');
    const isPwrAvailable = checkAvailability('Power');

    if (!isVibAvailable && (day > 0 && this.state.observations[day-1]?.find(o=>o.type==='Vibration')?.availability === 'Available')) {
       this.state.events.push({ day, message: `Vibration sensor temporarily unavailable.`, type: 'warning' });
    }

    const obs: SensorObservation[] = [
      { id: 'sen-vib-1', type: 'Vibration', value: isVibAvailable ? Math.max(0, obsVibration) : null, unit: 'mm/s', timestamp, day, quality: isVibAvailable ? 'Medium' : 'Unavailable', availability: isVibAvailable ? 'Available' : 'Unavailable' },
      { id: 'sen-temp-1', type: 'Temperature', value: isTempAvailable ? obsTemp : null, unit: '°C', timestamp, day, quality: isTempAvailable ? 'High' : 'Unavailable', availability: isTempAvailable ? 'Available' : 'Unavailable' },
      { id: 'sen-spd-1', type: 'Speed', value: isSpdAvailable ? obsSpeed : null, unit: 'RPM', timestamp, day, quality: isSpdAvailable ? 'High' : 'Unavailable', availability: isSpdAvailable ? 'Available' : 'Unavailable' },
      { id: 'sen-load-1', type: 'Load', value: isLoadAvailable ? obsLoad : null, unit: '%', timestamp, day, quality: isLoadAvailable ? 'High' : 'Unavailable', availability: isLoadAvailable ? 'Available' : 'Unavailable' },
      { id: 'sen-strs-1', type: 'Stress', value: isStrsAvailable ? obsStress : null, unit: 'MPa', timestamp, day, quality: isStrsAvailable ? 'Medium' : 'Unavailable', availability: isStrsAvailable ? 'Available' : 'Unavailable' },
      { id: 'sen-pwr-1', type: 'Power', value: isPwrAvailable ? obsPower : null, unit: 'kW', timestamp, day, quality: isPwrAvailable ? 'Medium' : 'Unavailable', availability: isPwrAvailable ? 'Available' : 'Unavailable' }
    ];

    this.state.observations.push(obs);

    // Stage 4E.1a: Closed-loop inspection evidence generation (uses isolated inspectionPrng)
    if (config.closedLoopInspection && completedInspectionsThisStep.length > 0) {
      if (!this.state.inspectionResults) {
        this.state.inspectionResults = [];
      }
      for (const inv of completedInspectionsThisStep) {
        const inspResult = this.generateInspectionResult(
          inv,
          day,
          timestamp,
          newD,
          actualLoad,
          actualTemp,
          actualSpeed,
          actualStress,
          actualPower,
          config
        );
        this.state.inspectionResults.push(inspResult);
      }
    }

    this.state.day++;
  }

  private generateInspectionResult(
    inv: SimulationInterventionState,
    day: number,
    timestamp: string,
    trueD: number,
    actualLoad: number,
    actualTemp: number,
    actualSpeed: number,
    actualStress: number,
    actualPower: number,
    config: SimulationConfig
  ): InspectionResult {
    const qualityMode = config.inspectionQuality ?? 'Standard';
    const noiseMultiplier = qualityMode === 'Standard' ? 1.0 : qualityMode === 'Noisy' ? 2.5 : 3.5;

    // Portable field-instrument measurement model with independent noise from inspectionPrng
    const vibNoiseStd = Number((0.12 * noiseMultiplier).toFixed(3));
    const tempNoiseStd = Number((0.5 * noiseMultiplier).toFixed(3));
    const spdNoiseStd = Number((2.5 * noiseMultiplier).toFixed(3));
    const loadNoiseStd = Number((0.8 * noiseMultiplier).toFixed(3));
    const strsNoiseStd = Number((2.0 * noiseMultiplier).toFixed(3));
    const pwrNoiseStd = Number((5.0 * noiseMultiplier).toFixed(3));

    const calVib = Number(Math.max(0, 1.0 + 5.0 * trueD + 0.05 * (actualLoad - 70) + this.inspectionPrng.nextGaussian() * vibNoiseStd).toFixed(3));
    const calTemp = Number((actualTemp + this.inspectionPrng.nextGaussian() * tempNoiseStd).toFixed(2));
    const calSpeed = Number((actualSpeed + this.inspectionPrng.nextGaussian() * spdNoiseStd).toFixed(1));
    const calLoad = Number(Math.max(0, Math.min(100, actualLoad + this.inspectionPrng.nextGaussian() * loadNoiseStd)).toFixed(2));
    const calStress = Number((actualStress + this.inspectionPrng.nextGaussian() * strsNoiseStd).toFixed(2));
    const calPower = Number((actualPower + this.inspectionPrng.nextGaussian() * pwrNoiseStd).toFixed(2));

    // Deterministic per-channel verification reliability under inspectionPrng
    const verifyChannel = (sensorType: SensorVerificationRecord['sensorType']): boolean => {
      const draw = this.inspectionPrng.next();
      if (qualityMode === 'Standard') {
        return true;
      }
      if (qualityMode === 'Noisy') {
        // Under noisy field conditions, secondary channels or high-load vibration can fail verification
        if (sensorType === 'Stress' || sensorType === 'Power') return draw >= 0.35;
        if (sensorType === 'Vibration' && actualLoad > 85) return draw >= 0.25;
        return draw >= 0.10;
      }
      // Conflicting mode: does not automatically verify every channel
      if (sensorType === 'Speed' || sensorType === 'Load') return draw >= 0.20;
      return draw >= 0.55;
    };

    // Identify whether each online sensor channel has explicitly faulted or drifted
    // by comparing the channel's most recent online observation against the portable reference instrument
    const isChannelFaultyOrDrifted = (
      sensorType: SensorVerificationRecord['sensorType'],
      calVal: number,
      verifiedWorking: boolean
    ): boolean => {
      if (!verifiedWorking) return false;
      // Find latest available online reading for this sensor and its corresponding online load
      let latestVal: number | null = null;
      let latestObsDay = -1;
      let latestLoad = calLoad;
      for (let d = day; d >= Math.max(0, day - 13); d--) {
        const dayObs = this.state.observations[d];
        if (!dayObs) continue;
        const obs = dayObs.find(o => o.type === sensorType);
        if (obs && obs.availability === 'Available' && obs.value !== null) {
          latestVal = obs.value;
          latestObsDay = d;
          const loadObs = dayObs.find(o => o.type === 'Load');
          if (loadObs && loadObs.availability === 'Available' && loadObs.value !== null) {
            latestLoad = loadObs.value;
          }
          break;
        }
      }
      if (latestVal === null) return false;

      const deltaLoad = latestObsDay === day ? 0 : (calLoad - latestLoad);
      const nl = { ...defaultSimulationConfig.noiseLevels, ...(config.noiseLevels || {}) };

      if (sensorType === 'Vibration') {
        const expectedAtCalLoad = latestVal + 0.05 * deltaLoad;
        const threshold = latestObsDay === day ? Math.max(1.2, 2.5 * nl.vibration) : 1.35;
        return Math.abs(expectedAtCalLoad - calVib) > threshold;
      }
      if (sensorType === 'Temperature') {
        const expectedAtCalLoad = latestVal + 0.5 * deltaLoad;
        const threshold = latestObsDay === day ? Math.max(6.0, 2.2 * nl.temperature) : 7.5;
        return Math.abs(expectedAtCalLoad - calTemp) > threshold;
      }
      if (sensorType === 'Stress') {
        const expectedAtCalLoad = latestVal + 0.8 * deltaLoad;
        const threshold = latestObsDay === day ? Math.max(20.0, 2.5 * nl.stress) : 22.0;
        return Math.abs(expectedAtCalLoad - calStress) > threshold;
      }
      if (sensorType === 'Power') {
        const expectedAtCalLoad = latestVal + 20.0 * deltaLoad;
        const threshold = latestObsDay === day ? Math.max(55.0, 2.5 * nl.power) : Math.max(115.0, 2.8 * nl.power);
        return Math.abs(expectedAtCalLoad - calPower) > threshold;
      }
      return false;
    };

    const rawChannels: Array<{
      sensorType: SensorVerificationRecord['sensorType'];
      calibratedReading: number;
      unit: string;
      measurementNoiseStd: number;
    }> = [
      { sensorType: 'Vibration', calibratedReading: calVib, unit: 'mm/s', measurementNoiseStd: vibNoiseStd },
      { sensorType: 'Temperature', calibratedReading: calTemp, unit: '°C', measurementNoiseStd: tempNoiseStd },
      { sensorType: 'Speed', calibratedReading: calSpeed, unit: 'RPM', measurementNoiseStd: spdNoiseStd },
      { sensorType: 'Load', calibratedReading: calLoad, unit: '%', measurementNoiseStd: loadNoiseStd },
      { sensorType: 'Stress', calibratedReading: calStress, unit: 'MPa', measurementNoiseStd: strsNoiseStd },
      { sensorType: 'Power', calibratedReading: calPower, unit: 'kW', measurementNoiseStd: pwrNoiseStd }
    ];

    const sensorVerifications: SensorVerificationRecord[] = rawChannels.map(ch => {
      const verifiedWorking = verifyChannel(ch.sensorType);
      const faultyOrDrifted = isChannelFaultyOrDrifted(ch.sensorType, ch.calibratedReading, verifiedWorking);
      return {
        sensorType: ch.sensorType,
        verifiedWorking,
        calibratedReading: ch.calibratedReading,
        unit: ch.unit,
        measurementNoiseStd: ch.measurementNoiseStd,
        faultyOrDrifted
      };
    });

    // Noisy physical wear index measurement (never exposes raw trueD)
    const wearNoiseStd = qualityMode === 'Standard' ? 0.035 : qualityMode === 'Noisy' ? 0.085 : 0.11;
    let wearNoise = this.inspectionPrng.nextGaussian() * wearNoiseStd;
    if (Math.abs(wearNoise) < 0.005) {
      wearNoise = wearNoise >= 0 ? 0.008 : -0.008;
    }

    let rawObservedWear = trueD + wearNoise;
    let measurementConfidence: 'High' | 'Moderate' | 'Low' = actualLoad > 90 ? 'Moderate' : 'High';
    let inspectionUncertainty = measurementConfidence === 'High' ? 0.07 : 0.11;
    let contradictionResolved = true;

    if (qualityMode === 'Noisy') {
      measurementConfidence = actualLoad > 85 ? 'Low' : 'Moderate';
      inspectionUncertainty = measurementConfidence === 'Moderate' ? 0.15 : 0.21;
      const verifiedCount = sensorVerifications.filter(v => v.verifiedWorking).length;
      contradictionResolved = verifiedCount >= 5 && measurementConfidence === 'Moderate';
    } else if (qualityMode === 'Conflicting') {
      // Deterministic under inspectionPrng: does not fabricate identical severe conflict on every single run
      const conflictDraw = this.inspectionPrng.next();
      const magnitudeDraw = this.inspectionPrng.next();
      const direction = trueD < 0.50 ? 1 : -1;
      if (conflictDraw < 0.75) {
        // Strong probe-coupling or acoustic-reflection artifact causing substantial disagreement with telemetry
        const conflictOffset = direction * (0.42 + 0.16 * magnitudeDraw);
        rawObservedWear = trueD + conflictOffset;
        measurementConfidence = 'Low';
        inspectionUncertainty = 0.26;
        contradictionResolved = false;
      } else {
        // Moderate ambiguity / partial disagreement under Conflicting mode
        const moderateOffset = direction * (0.20 + 0.10 * magnitudeDraw);
        rawObservedWear = trueD + moderateOffset;
        measurementConfidence = 'Moderate';
        inspectionUncertainty = 0.18;
        contradictionResolved = false;
      }
    }

    const observedWearIndex = Number(Math.max(0, Math.min(1, rawObservedWear)).toFixed(4));

    let observedConditionBand: InspectionResult['physicalObservation']['observedConditionBand'] = 'Healthy';
    if (observedWearIndex >= 0.85) observedConditionBand = 'Critical';
    else if (observedWearIndex >= 0.65) observedConditionBand = 'Severe degradation';
    else if (observedWearIndex >= 0.40) observedConditionBand = 'Moderate degradation';
    else if (observedWearIndex >= 0.20) observedConditionBand = 'Early degradation';

    const validityWindowDays = config.inspectionValidityDays ?? 5;

    // Stage 4E.1a.1: Align physical anomaly detection with documented degradation bands (>= 0.20 is Early degradation or worse)
    // and separate physical degradation detection from sensor-fault/drift detection
    const anomalyDetected = observedWearIndex >= 0.20;
    const sensorDriftDetected = sensorVerifications.some(v => v.faultyOrDrifted === true);
    const verifiedCount = sensorVerifications.filter(v => v.verifiedWorking).length;

    const findingsSummary = anomalyDetected
      ? `Field inspection (${qualityMode}) at ${timestamp} verified ${verifiedCount}/6 sensor channels and observed ${observedConditionBand.toLowerCase()} (measured wear index ${(observedWearIndex * 100).toFixed(1)}% ± ${(inspectionUncertainty * 50).toFixed(1)}%).`
      : `Field inspection (${qualityMode}) at ${timestamp} verified ${verifiedCount}/6 sensor channels and confirmed healthy physical condition (measured wear index ${(observedWearIndex * 100).toFixed(1)}% ± ${(inspectionUncertainty * 50).toFixed(1)}%).`;

    return {
      inspectionId: `insp-${inv.interventionId}-d${day}`,
      interventionId: inv.interventionId,
      sourceDecisionId: inv.sourceDecisionId,
      assetId: inv.targetAssetId || 'ast-sim-001',
      completedDay: day,
      timestamp,
      validityWindowDays,
      inspectionQuality: qualityMode,
      measurementConfidence,
      sensorVerifications,
      physicalObservation: {
        observedConditionBand,
        observedWearIndex,
        inspectionUncertainty,
        methodology: 'Ultrasonic & Thermographic Field Verification'
      },
      anomalyConfirmation: {
        anomalyDetected,
        physicalConditionStatus: observedConditionBand,
        contradictionResolved,
        sensorDriftDetected,
        findingsSummary
      },
      provenance: {
        evidenceType: 'Inspection',
        generator: 'SimulationInspectionMeasurementModel',
        modelVersion: 'inspection-model-v0.1a.1'
      }
    };
  }
  
  public reset() {
    const baseSeed = this.state.config.seed ?? 12345;
    this.prng = new PRNG(baseSeed);
    this.inspectionPrng = new PRNG(((baseSeed * 31) + 7919) % 233280 || 13579);
    this.state = {
      day: 0,
      config: this.state.config,
      groundTruth: [],
      observations: [],
      inspectionResults: [],
      events: [{ day: 0, message: 'Simulation initialized.', type: 'info' }],
      activeInterventions: [],
      operationalDirectives: [],
      isPaused: true
    };
    this.step();
  }
}
