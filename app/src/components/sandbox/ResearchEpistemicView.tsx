import React, { useState } from 'react';
import { ComparativeExperimentRun } from '../../domain/policy';
import { SimulationConfig, defaultSimulationConfig } from '../../simulation/models';
import { ComparativeExperimentRunner } from '../../evaluation/comparativeExperiment';
import { AegisBaselinePolicy } from '../../evaluation/policies/aegisBaseline';
import { AegisAdaptivePolicy, AegisAdaptiveUrgencyOnlyPolicy, epistemicReliabilityVersionExport, actionPostureVersionExport, urgencyEpistemicEvaluationVersion } from '../../evaluation/policies/aegisAdaptive';
import { AegisStage4DPolicy } from '../../evaluation/policies/aegisStage4D';
import { calculateConditionIntegrity } from '../../evaluation/conditionIntegrity';
import { ReactivePolicy } from '../../evaluation/policies/reactive';
import { ThresholdPolicy } from '../../evaluation/policies/threshold';
import { PredictionOnlyPolicy } from '../../evaluation/policies/predictionOnly';
import { 
    AlertTriangle, 
    ShieldAlert, 
    CheckCircle2, 
    Scale, 
    Layers, 
    Eye, 
    Search, 
    Wrench, 
    ArrowRight, 
    Clock, 
    RefreshCw,
    Sliders,
    Play
} from 'lucide-react';

interface PolicySummary {
    policyId: string;
    count: number;
    failureRate: number;
    decisionConflictRate: number | null;
    diagnosticConflictRate: number | null;
    conflictRate: number;
    decisionPostures: Record<string, number>;
    diagnosticPostures: Record<string, number>;
    postures: Record<string, number>;
    avgDowntime: number;
    avgInterventions: number;
    avgInspections: number;
    avgReliability: number | null;
}

export function ResearchEpistemicView({ currentConfig }: { currentConfig: SimulationConfig }) {
    const [runs, setRuns] = useState<ComparativeExperimentRun[]>([]);
    const [isRunning, setIsRunning] = useState(false);
    const [activeTab, setActiveTab] = useState<'matrix' | 'sensor_dropout' | 'prediction_instability' | 'window_compression' | 'stress_test' | 'ablation'>('matrix');
    const [selectedRun, setSelectedRun] = useState<ComparativeExperimentRun | null>(null);
    const [seedCount, setSeedCount] = useState<number>(2);
    const [progressInfo, setProgressInfo] = useState<{ current: number; total: number; conditionName: string; percent: number } | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [lastCompletedTab, setLastCompletedTab] = useState<string | null>(null);

    const safeConfig: SimulationConfig = {
        ...defaultSimulationConfig,
        ...(currentConfig || {}),
        noiseLevels: {
            ...defaultSimulationConfig.noiseLevels,
            ...(currentConfig?.noiseLevels || {})
        }
    };

    const runSuite = async (tab: typeof activeTab) => {
        setIsRunning(true);
        setErrorMessage(null);
        setProgressInfo({ current: 0, total: 1, conditionName: 'Initializing simulation...', percent: 0 });

        try {
            const count = Math.max(1, seedCount);
            const seeds = Array.from({ length: count }, (_, i) => i + 1);
            let results: ComparativeExperimentRun[] = [];

            if (tab === 'matrix') {
                const policies = [
                    new AegisAdaptivePolicy(), // Full Stage 4E (aegis-adaptive-v0.1)
                    new AegisAdaptiveUrgencyOnlyPolicy(), // Urgency-Only Ablation (aegis-adaptive-urgency-only-v0.1)
                    new AegisStage4DPolicy() // True Stage 4D Baseline (aegis-stage4d-v0.1)
                ];
                // For matrix: 8 conditions * seeds * 3 policies
                results = await ComparativeExperimentRunner.runUrgencyEpistemicMatrix(
                    'exp-a-matrix', 
                    safeConfig, 
                    policies, 
                    seeds,
                    (p) => setProgressInfo(p)
                );
            } else if (tab === 'sensor_dropout') {
                const policies = [
                    new AegisAdaptivePolicy(),
                    new AegisAdaptiveUrgencyOnlyPolicy(),
                    new AegisStage4DPolicy(),
                    new AegisBaselinePolicy(),
                    new PredictionOnlyPolicy(),
                    new ReactivePolicy()
                ];
                const dropouts = [0.0, 0.25, 0.50, 0.75];
                results = await ComparativeExperimentRunner.runSensorDegradationSweep('exp-b-dropout', safeConfig, dropouts, seeds.slice(0, Math.min(count, 5)), policies, 40);
            } else if (tab === 'prediction_instability') {
                const policies = [
                    new AegisAdaptivePolicy(),
                    new AegisAdaptiveUrgencyOnlyPolicy(),
                    new AegisStage4DPolicy(),
                    new AegisBaselinePolicy(),
                    new PredictionOnlyPolicy()
                ];
                const noiseScales = [0.5, 1.0, 2.5, 4.0];
                results = await ComparativeExperimentRunner.runPredictionInstabilitySweep('exp-c-instability', safeConfig, noiseScales, seeds.slice(0, Math.min(count, 5)), policies, 40);
            } else if (tab === 'window_compression') {
                const policies = [
                    new AegisAdaptivePolicy(),
                    new AegisAdaptiveUrgencyOnlyPolicy(),
                    new AegisStage4DPolicy(),
                    new AegisBaselinePolicy(),
                    new ThresholdPolicy()
                ];
                const windows = [14, 7, 3, 1];
                results = await ComparativeExperimentRunner.runDecisionWindowSweep('exp-d-window', safeConfig, windows, seeds.slice(0, Math.min(count, 5)), policies, 40);
            } else if (tab === 'stress_test') {
                const policies = [
                    new AegisAdaptivePolicy(),
                    new AegisAdaptiveUrgencyOnlyPolicy(),
                    new AegisStage4DPolicy(),
                    new AegisBaselinePolicy(),
                    new ReactivePolicy(),
                    new ThresholdPolicy(),
                    new PredictionOnlyPolicy()
                ];
                results = await ComparativeExperimentRunner.runCombinedStressTest('exp-e-stress', safeConfig, seeds.slice(0, Math.min(count, 5)), policies, 40);
            } else if (tab === 'ablation') {
                const policies = [
                    new AegisBaselinePolicy(),
                    new AegisStage4DPolicy(), // True Stage 4D Baseline
                    new AegisAdaptivePolicy({ useContextualInfoValue: false }), // No CIV
                    new AegisAdaptiveUrgencyOnlyPolicy(), // Urgency-Only Ablation
                    new AegisAdaptivePolicy() // Full Stage 4E
                ];
                results = await ComparativeExperimentRunner.runCombinedStressTest('ablation-4e', safeConfig, seeds.slice(0, Math.min(count, 5)), policies, 40);
            }

            setRuns(results);
            setSelectedRun(results[0] || null);
            setLastCompletedTab(tab);
            setProgressInfo(null);
        } catch (e: any) {
            console.error('Experiment failed', e);
            setErrorMessage(e?.message || 'An error occurred while executing the simulation experiment.');
            setProgressInfo(null);
        } finally {
            setIsRunning(false);
        }
    };

    // Calculate aggregated metrics by policy
    const policySummaries = (): PolicySummary[] => {
        const uniquePolicies = [...new Set(runs.map(r => r.policyId))];
        return uniquePolicies.map(pId => {
            const pRuns = runs.filter(r => r.policyId === pId);
            const count = pRuns.length;
            if (count === 0) return null;

            const isStage4D = pId === 'aegis-stage4d-v0.1' || pId === 'aegis-baseline';
            const isUrgencyOnly = pId === 'aegis-adaptive-urgency-only-v0.1' || pId === 'aegis-adaptive-no-epistemic-v0.1';

            const failures = pRuns.filter(r => r.metrics?.isFailed).length;
            const failureRate = (failures / count) * 100;

            const decisionConflicts = pRuns.filter(r => r.decisionConflict === true).length;
            const decisionConflictRate = isStage4D ? null : (decisionConflicts / count) * 100;

            const diagnosticConflicts = pRuns.filter(r => r.diagnosticConflict === true).length;
            const diagnosticConflictRate = isStage4D ? null : (diagnosticConflicts / count) * 100;

            const conflictRate = decisionConflictRate ?? 0;

            const decisionPostures: Record<string, number> = {};
            const diagnosticPostures: Record<string, number> = {};
            const postures: Record<string, number> = {};
            let totalDowntime = 0;
            let totalInterventions = 0;
            let totalInspections = 0;
            let totalReliability = 0;
            let reliabilityCount = 0;

            pRuns.forEach(r => {
                if (r.decisionActionPosture) {
                    decisionPostures[r.decisionActionPosture] = (decisionPostures[r.decisionActionPosture] || 0) + 1;
                }
                if (r.diagnosticActionPosture) {
                    diagnosticPostures[r.diagnosticActionPosture] = (diagnosticPostures[r.diagnosticActionPosture] || 0) + 1;
                }
                const post = r.actionPosture || (isStage4D ? 'Stage 4D' : isUrgencyOnly ? 'Urgency Only' : 'Observe');
                postures[post] = (postures[post] || 0) + 1;

                totalDowntime += (r.metrics?.maintenanceDowntime || 0);
                totalInterventions += (r.actionDistribution?.['Physical Intervention'] || 0);
                totalInspections += (r.actionDistribution?.['Inspection'] || r.actionDistribution?.['Information Gathering'] || 0);
                if (r.epistemicReliabilityScore !== undefined && r.epistemicReliabilityScore !== null) {
                    totalReliability += r.epistemicReliabilityScore;
                    reliabilityCount++;
                }
            });

            const avgDowntime = totalDowntime / count;
            const avgInterventions = totalInterventions / count;
            const avgInspections = totalInspections / count;
            const avgReliability = reliabilityCount > 0 ? totalReliability / reliabilityCount : null;

            return {
                policyId: String(pId),
                count,
                failureRate,
                decisionConflictRate,
                diagnosticConflictRate,
                conflictRate,
                decisionPostures,
                diagnosticPostures,
                postures,
                avgDowntime,
                avgInterventions,
                avgInspections,
                avgReliability
            };
        }).filter((item): item is PolicySummary => item !== null);
    };

    const summaries = policySummaries();

    // Derived seed and matrix metrics
    const executedSeeds = [...new Set(runs.map(r => r.seed))];
    const executedSeedCount = executedSeeds.length || (runs.length > 0 ? Math.round(runs.length / 24) : 0);

    // Calculate condition integrity statistics for Experiment A
    const {
        matrixRuns,
        verifiedRuns,
        integrityPassRate,
        highReq,
        highMet,
        lowReq,
        lowMet,
        conditionIntegritySummary
    } = calculateConditionIntegrity(runs);

    return (
        <div id="research-epistemic-container" className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-slate-100 space-y-6 shadow-xl">
            {/* Header with Badges */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950 text-emerald-300 border border-emerald-800">
                            STAGE 4E
                        </span>
                        <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                            Epistemic Risk, Urgency & Decision Thresholds
                        </h2>
                    </div>
                    <p className="text-sm text-slate-400 mt-1 max-w-2xl">
                        Investigating how Aegis balances decision urgency against uncertain or degraded evidence. Tests whether accounting for epistemic reliability prevents false-positive interventions while managing critical degradation.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
                    <span className="px-2 py-1 bg-slate-800 rounded border border-slate-700">rel:{epistemicReliabilityVersionExport}</span>
                    <span className="px-2 py-1 bg-slate-800 rounded border border-slate-700">pos:{actionPostureVersionExport}</span>
                    <span className="px-2 py-1 bg-slate-800 rounded border border-slate-700">eval:{urgencyEpistemicEvaluationVersion}</span>
                </div>
            </div>

            {/* Experiment Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/60 p-2 rounded-lg border border-slate-800/80">
                <div className="flex flex-wrap gap-1">
                    {[
                        { id: 'matrix', label: 'Exp A: Urgency × Reliability Matrix', icon: Scale },
                        { id: 'sensor_dropout', label: 'Exp B: Sensor Dropout Sweep', icon: AlertTriangle },
                        { id: 'prediction_instability', label: 'Exp C: Prediction Instability', icon: RefreshCw },
                        { id: 'window_compression', label: 'Exp D: Window Compression', icon: Clock },
                        { id: 'stress_test', label: 'Exp E: Combined Stress Test', icon: ShieldAlert },
                        { id: 'ablation', label: 'Ablation Study', icon: Layers }
                    ].map(tab => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                id={`tab-${tab.id}`}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                                    active 
                                        ? 'bg-emerald-600 text-white shadow-sm' 
                                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                {/* Controls */}
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span>Seeds:</span>
                        <select 
                            id="select-seed-count"
                            value={seedCount} 
                            onChange={(e) => setSeedCount(Number(e.target.value))}
                            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
                        >
                            <option value={1}>1 (Fastest — 24 runs)</option>
                            <option value={2}>2 (Fast — 48 runs)</option>
                            <option value={3}>3 (Standard — 72 runs)</option>
                            <option value={5}>5 (Thorough — 120 runs)</option>
                            <option value={10}>10 (Extended — 240 runs)</option>
                            <option value={20}>20 (Comprehensive — 480 runs)</option>
                        </select>
                    </div>

                    <button
                        id="btn-run-stage4e-suite"
                        onClick={() => runSuite(activeTab)}
                        disabled={isRunning}
                        className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-md shadow flex items-center gap-2 transition-colors cursor-pointer"
                    >
                        {isRunning ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <Play className="w-3.5 h-3.5 fill-white" />
                        )}
                        {isRunning ? 'Running Experiment...' : (
                            activeTab === 'matrix' ? 'Run Experiment A — Urgency × Reliability' :
                            activeTab === 'sensor_dropout' ? 'Run Experiment B — Sensor Dropout' :
                            activeTab === 'prediction_instability' ? 'Run Experiment C — Prediction Instability' :
                            activeTab === 'window_compression' ? 'Run Experiment D — Window Compression' :
                            activeTab === 'stress_test' ? 'Run Experiment E — Combined Stress Test' :
                            'Run Stage 4E Ablation Study'
                        )}
                    </button>
                </div>
            </div>

            {/* Experiment Description Banner */}
            <div className="bg-slate-800/40 border border-slate-800 rounded-lg p-4 text-xs text-slate-300">
                {activeTab === 'matrix' && (
                    <div className="space-y-3">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="space-y-1">
                                <p><strong className="text-emerald-400 text-sm">Experiment A — Urgency × Reliability Matrix:</strong> Systematically spans 8 conditions across Low, Moderate, High, and Critical Urgency crossed with High vs Low Epistemic Reliability to verify Action Posture transitions (Observe, Investigate, Prepare, Act, Escalate).</p>
                                <p className="text-[11px] text-slate-400">
                                    Compares Aegis Adaptive (Full Stage 4E) vs Aegis Adaptive Urgency-Only (Ablation) vs Aegis Stage 4D (True Baseline) across all 8 states.
                                </p>
                            </div>
                            <button
                                id="btn-run-experiment-a"
                                onClick={() => runSuite('matrix')}
                                disabled={isRunning}
                                className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow flex items-center gap-2 transition-all cursor-pointer"
                            >
                                {isRunning ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <Play className="w-3.5 h-3.5 fill-white" />
                                )}
                                {isRunning ? 'Running Experiment A...' : 'Run Experiment A — Urgency × Reliability'}
                            </button>
                        </div>
                    </div>
                )}
                {activeTab === 'sensor_dropout' && (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <p><strong className="text-emerald-400 text-sm">Experiment B (Sensor Degradation):</strong> Evaluates whether sensor dropout (0%, 25%, 50%, 75%) causes false-positive physical intervention in naive adaptive policies, and whether Epistemic Reliability protects against premature commitment.</p>
                        </div>
                        <button
                            onClick={() => runSuite('sensor_dropout')}
                            disabled={isRunning}
                            className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow flex items-center gap-2 transition-all cursor-pointer"
                        >
                            {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                            {isRunning ? 'Running Exp B...' : 'Run Experiment B'}
                        </button>
                    </div>
                )}
                {activeTab === 'prediction_instability' && (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <p><strong className="text-emerald-400 text-sm">Experiment C (Prediction Instability):</strong> Sweeps noise and conflicting sensor signals to test whether Epistemic Reliability detects prediction trajectory dispersion and shifts posture to Investigate or Escalate.</p>
                        </div>
                        <button
                            onClick={() => runSuite('prediction_instability')}
                            disabled={isRunning}
                            className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow flex items-center gap-2 transition-all cursor-pointer"
                        >
                            {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                            {isRunning ? 'Running Exp C...' : 'Run Experiment C'}
                        </button>
                    </div>
                )}
                {activeTab === 'window_compression' && (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <p><strong className="text-emerald-400 text-sm">Experiment D (Decision Window Compression):</strong> Compresses the available decision window from 14 days down to 1 day to measure when decision urgency legitimately overrides information gathering.</p>
                        </div>
                        <button
                            onClick={() => runSuite('window_compression')}
                            disabled={isRunning}
                            className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow flex items-center gap-2 transition-all cursor-pointer"
                        >
                            {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                            {isRunning ? 'Running Exp D...' : 'Run Experiment D'}
                        </button>
                    </div>
                )}
                {activeTab === 'stress_test' && (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <p><strong className="text-emerald-400 text-sm">Experiment E (Combined Stress Test):</strong> Multi-dimensional stress test combining rapid degradation acceleration, short decision windows, and sensor dropout across matched baseline and adaptive policies.</p>
                        </div>
                        <button
                            onClick={() => runSuite('stress_test')}
                            disabled={isRunning}
                            className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow flex items-center gap-2 transition-all cursor-pointer"
                        >
                            {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                            {isRunning ? 'Running Exp E...' : 'Run Experiment E'}
                        </button>
                    </div>
                )}
                {activeTab === 'ablation' && (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <p><strong className="text-emerald-400 text-sm">Ablation Study:</strong> Compares Aegis Baseline, Aegis Adaptive (Full Stage 4E), Aegis Adaptive without CIV, and Aegis Adaptive without Epistemic Reliability to isolate the specific contribution of each research mechanism.</p>
                        </div>
                        <button
                            onClick={() => runSuite('ablation')}
                            disabled={isRunning}
                            className="shrink-0 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow flex items-center gap-2 transition-all cursor-pointer"
                        >
                            {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                            {isRunning ? 'Running Ablation...' : 'Run Ablation Study'}
                        </button>
                    </div>
                )}
            </div>

            {/* Error Display */}
            {errorMessage && (
                <div className="bg-rose-950/60 border border-rose-800 rounded-lg p-4 text-rose-200 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                        <div>
                            <h4 className="text-xs font-semibold text-rose-300">Experiment Execution Error</h4>
                            <p className="text-xs text-rose-200/90 mt-0.5">{errorMessage}</p>
                        </div>
                    </div>
                    <button
                        onClick={() => runSuite(activeTab)}
                        className="px-3 py-1.5 bg-rose-800 hover:bg-rose-700 text-xs font-medium rounded text-white shrink-0 cursor-pointer"
                    >
                        Retry Experiment
                    </button>
                </div>
            )}

            {/* Progress Display */}
            {isRunning && progressInfo && (
                <div className="bg-slate-950/80 border border-emerald-800/80 rounded-lg p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-emerald-300 flex items-center gap-2">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                            Simulating: {progressInfo.conditionName}
                        </span>
                        <span className="font-mono text-slate-400">
                            {progressInfo.current} / {progressInfo.total} ({progressInfo.percent}%)
                        </span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div 
                            className="bg-emerald-500 h-2 transition-all duration-300 rounded-full" 
                            style={{ width: `${Math.max(5, progressInfo.percent)}%` }}
                        />
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center justify-between">
                        <span>Running multi-policy simulation across 30 days...</span>
                        <span className="font-mono text-slate-500">Seed iteration in progress</span>
                    </div>
                </div>
            )}

            {/* Success Notification */}
            {!isRunning && lastCompletedTab && runs.length > 0 && (
                <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-lg p-3 text-xs text-emerald-300 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                            Experiment completed successfully! Analyzed <strong>{runs.length}</strong> comparative policy runs
                            {activeTab === 'matrix' && (
                                <> (<strong>8</strong> conditions × <strong>3</strong> policies × <strong>{executedSeedCount}</strong> seeds)</>
                            )}.
                        </span>
                    </div>
                    <span className="text-[11px] text-emerald-400/80 font-mono">
                        Active: {activeTab}
                    </span>
                </div>
            )}

            {/* Empty State when no runs yet */}
            {!isRunning && runs.length === 0 && !errorMessage && (
                <div className="bg-slate-950/40 border border-dashed border-slate-800 rounded-xl p-8 text-center space-y-3">
                    <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center mx-auto text-emerald-400">
                        <Scale className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="text-sm font-semibold text-slate-200">No Experiment Runs Executed Yet</div>
                        <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                            Click <strong className="text-emerald-400">Run Experiment A — Urgency × Reliability</strong> to evaluate and audit policy postures across 8 urgency and epistemic reliability conditions.
                        </p>
                    </div>
                    <button
                        onClick={() => runSuite(activeTab)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-lg shadow inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        Run Experiment A — Urgency × Reliability
                    </button>
                </div>
            )}

            {/* Results Overview */}
            {runs.length > 0 && (
                <div className="space-y-6">
                    {/* Experiment A Condition Integrity Validation Report */}
                    {activeTab === 'matrix' && matrixRuns.length > 0 && (
                        <div id="condition-integrity-report" className="bg-slate-950/80 border border-slate-800 rounded-xl p-5 space-y-4 shadow-lg">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                                            INTEGRITY VALIDATION
                                        </span>
                                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                            Experiment A — Reliability Condition Integrity Report
                                        </h3>
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1">
                                        Explicitly verifies that the evidence manipulation in each run achieved its requested reliability band (separating experimental setup condition from measured result).
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 text-xs">
                                    <span className="px-3 py-1 bg-emerald-950/80 text-emerald-300 border border-emerald-800 rounded-md font-mono text-xs font-semibold flex items-center gap-1.5">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                        Pass Rate: {integrityPassRate.toFixed(1)}% ({verifiedRuns.length}/{matrixRuns.length} Runs)
                                    </span>
                                </div>
                            </div>

                            {/* Integrity KPI Cards */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800">
                                    <span className="text-[10px] text-slate-400 uppercase font-medium block">Executed Matrix Structure</span>
                                    <div className="text-sm font-bold text-white font-mono mt-0.5">
                                        8 × 3 × {executedSeedCount} = {runs.length} Runs
                                    </div>
                                    <span className="text-[10px] text-slate-500 block mt-0.5">8 Conditions · 3 Policies · {executedSeedCount} Seeds</span>
                                </div>

                                <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800">
                                    <span className="text-[10px] text-slate-400 uppercase font-medium block">Requested High Reliability</span>
                                    <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                                        {highMet.length} / {highReq.length} ({highReq.length > 0 ? ((highMet.length / highReq.length) * 100).toFixed(0) : 0}%)
                                    </div>
                                    <span className="text-[10px] text-slate-500 block mt-0.5">Target: High Band (≥80/100)</span>
                                </div>

                                <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800">
                                    <span className="text-[10px] text-slate-400 uppercase font-medium block">Requested Low Reliability</span>
                                    <div className="text-sm font-bold text-amber-400 font-mono mt-0.5">
                                        {lowMet.length} / {lowReq.length} ({lowReq.length > 0 ? ((lowMet.length / lowReq.length) * 100).toFixed(0) : 0}%)
                                    </div>
                                    <span className="text-[10px] text-slate-500 block mt-0.5">Target: Low Band (35–59/100)</span>
                                </div>

                                <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800">
                                    <span className="text-[10px] text-slate-400 uppercase font-medium block">Condition Divergence</span>
                                    <div className="text-sm font-bold text-slate-200 font-mono mt-0.5">
                                        {matrixRuns.length - verifiedRuns.length} Divergent Runs
                                    </div>
                                    <span className="text-[10px] text-slate-500 block mt-0.5">Zero forced label overrides</span>
                                </div>
                            </div>

                            {/* 8 Condition Breakdown Table */}
                            <div className="border border-slate-800 rounded-lg overflow-hidden">
                                <div className="bg-slate-900/80 px-3.5 py-2 border-b border-slate-800 text-xs font-semibold text-slate-300 flex items-center justify-between">
                                    <span>Condition Verification Across All {executedSeedCount} Seeds</span>
                                    <span className="text-[11px] text-slate-400">Preserving requested condition vs measured epistemic result</span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-800/40 text-slate-400 border-b border-slate-800">
                                            <tr>
                                                <th className="py-2 px-3">Condition Name</th>
                                                <th className="py-2 px-3 text-center">Urgency</th>
                                                <th className="py-2 px-3 text-center">Requested Condition</th>
                                                <th className="py-2 px-3 text-center">Actual Epistemic Band</th>
                                                <th className="py-2 px-3 text-right">Avg Score</th>
                                                <th className="py-2 px-3 text-center">Condition Integrity</th>
                                                <th className="py-2 px-3 text-right">Runs</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/50 font-mono text-[11px]">
                                            {conditionIntegritySummary.map(c => (
                                                <tr key={c.name} className="hover:bg-slate-800/30 transition-colors">
                                                    <td className="py-2 px-3 text-slate-200 font-sans font-medium">{c.name}</td>
                                                    <td className="py-2 px-3 text-center">
                                                        <span className="px-1.5 py-0.5 bg-slate-800 rounded text-slate-300 text-[10px]">
                                                            {c.urgencyBand} ({c.targetUrgency})
                                                        </span>
                                                    </td>
                                                    <td className="py-2 px-3 text-center font-sans">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                                            c.requestedReliability === 'High' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-amber-950 text-amber-300 border border-amber-800'
                                                        }`}>
                                                            {c.requestedReliability}
                                                        </span>
                                                    </td>
                                                    <td className="py-2 px-3 text-center font-sans">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                                            c.actualBand === 'High' ? 'bg-emerald-900/60 text-emerald-200' :
                                                            c.actualBand === 'Low' ? 'bg-amber-900/60 text-amber-200' :
                                                            'bg-blue-900/60 text-blue-200'
                                                        }`}>
                                                            {c.actualBand}
                                                        </span>
                                                    </td>
                                                    <td className="py-2 px-3 text-right font-mono text-slate-200">
                                                        {c.avgScore.toFixed(0)} / 100
                                                    </td>
                                                    <td className="py-2 px-3 text-center font-sans">
                                                        {c.isFullyAchieved ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px] font-semibold">
                                                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                                                Achieved ({c.metCount}/{c.total})
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800 text-[10px] font-semibold">
                                                                <AlertTriangle className="w-3 h-3 text-rose-400" />
                                                                Divergent ({c.metCount}/{c.total})
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="py-2 px-3 text-right text-slate-400">{c.total}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Comparative Metrics Table */}
                    <div className="border border-slate-800 rounded-lg overflow-hidden">
                        <div className="bg-slate-950/80 px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                                Comparative Policy Performance ({activeTab === 'matrix' ? `8 Conditions × 3 Policies × ${executedSeedCount} Seeds = ${runs.length} Runs` : `Runs: ${runs.length}`})
                            </span>
                            <span className="text-[11px] text-slate-500">
                                Separating Diagnostic Posture from Decision Action Posture
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-800/60 text-slate-400 font-medium border-b border-slate-800">
                                    <tr>
                                        <th className="py-2.5 px-3">Policy ID</th>
                                        <th className="py-2.5 px-3 text-right">Runs</th>
                                        <th className="py-2.5 px-3 text-right">Failure Rate</th>
                                        <th className="py-2.5 px-3 text-center">Decision Postures</th>
                                        <th className="py-2.5 px-3 text-center">Diagnostic Postures</th>
                                        <th className="py-2.5 px-3 text-right">Decision Conflict</th>
                                        <th className="py-2.5 px-3 text-right">Diagnostic Conflict</th>
                                        <th className="py-2.5 px-3 text-right">Avg Interventions</th>
                                        <th className="py-2.5 px-3 text-right">Avg Downtime</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                                    {summaries.map(s => {
                                        if (!s) return null;
                                        const isAdaptive = s.policyId.includes('adaptive');
                                        const isStage4D = s.policyId.includes('stage4d') || s.policyId.includes('baseline');
                                        const isUrgencyOnly = s.policyId.includes('urgency-only') || s.policyId.includes('no-epistemic');

                                        return (
                                            <tr key={s.policyId} className={`hover:bg-slate-800/40 transition-colors ${isAdaptive ? 'bg-emerald-950/20' : ''}`}>
                                                <td className="py-2.5 px-3 font-semibold text-slate-200 flex items-center gap-1.5 font-sans">
                                                    {isAdaptive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                                                    {s.policyId}
                                                </td>
                                                <td className="py-2.5 px-3 text-right text-slate-400">{s.count}</td>
                                                <td className="py-2.5 px-3 text-right">
                                                    <span className={s.failureRate > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400 font-medium'}>
                                                        {s.failureRate.toFixed(1)}%
                                                    </span>
                                                </td>

                                                {/* Decision Postures */}
                                                <td className="py-2.5 px-3 text-center font-sans">
                                                    {isStage4D ? (
                                                        <span className="text-slate-500 font-mono text-[10px]">None (Stage 4D)</span>
                                                    ) : isUrgencyOnly ? (
                                                        <span className="text-amber-400/80 font-mono text-[10px]">Disabled (Urgency Only)</span>
                                                    ) : Object.keys(s.decisionPostures).length > 0 ? (
                                                        <div className="flex items-center justify-center gap-1">
                                                            {Object.entries(s.decisionPostures).map(([post, cnt]) => (
                                                                <span 
                                                                    key={post} 
                                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                                                        post === 'Act' ? 'bg-rose-950 text-rose-300 border border-rose-800' :
                                                                        post === 'Escalate' ? 'bg-amber-950 text-amber-300 border border-amber-800' :
                                                                        post === 'Prepare' ? 'bg-blue-950 text-blue-300 border border-blue-800' :
                                                                        post === 'Investigate' ? 'bg-purple-950 text-purple-300 border border-purple-800' :
                                                                        'bg-slate-800 text-slate-300'
                                                                    }`}
                                                                    title={`${post}: ${cnt}`}
                                                                >
                                                                    {post[0]}:{cnt}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-500 font-mono text-[10px]">None</span>
                                                    )}
                                                </td>

                                                {/* Diagnostic Postures */}
                                                <td className="py-2.5 px-3 text-center font-sans">
                                                    {isStage4D ? (
                                                        <span className="text-slate-500 font-mono text-[10px]">None (Stage 4D)</span>
                                                    ) : Object.keys(s.diagnosticPostures).length > 0 ? (
                                                        <div className="flex items-center justify-center gap-1">
                                                            {Object.entries(s.diagnosticPostures).map(([post, cnt]) => (
                                                                <span 
                                                                    key={post} 
                                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                                                        post === 'Act' ? 'bg-rose-950/80 text-rose-300 border border-rose-800/80' :
                                                                        post === 'Escalate' ? 'bg-amber-950/80 text-amber-300 border border-amber-800/80' :
                                                                        post === 'Prepare' ? 'bg-blue-950/80 text-blue-300 border border-blue-800/80' :
                                                                        post === 'Investigate' ? 'bg-purple-950/80 text-purple-300 border border-purple-800/80' :
                                                                        'bg-slate-800 text-slate-300'
                                                                    }`}
                                                                    title={`${post}: ${cnt}`}
                                                                >
                                                                    {post[0]}:{cnt}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-500 font-mono text-[10px]">None</span>
                                                    )}
                                                </td>

                                                {/* Decision Conflict Rate */}
                                                <td className="py-2.5 px-3 text-right">
                                                    {s.decisionConflictRate === null ? (
                                                        <span className="text-slate-500 text-[10px]">N/A (Pre-4E)</span>
                                                    ) : (
                                                        <span className={s.decisionConflictRate > 0 ? 'text-amber-400 font-semibold' : 'text-slate-400'}>
                                                            {s.decisionConflictRate.toFixed(1)}%{isUrgencyOnly ? ' (Ablated)' : ''}
                                                        </span>
                                                    )}
                                                </td>

                                                {/* Diagnostic Conflict Rate */}
                                                <td className="py-2.5 px-3 text-right">
                                                    {s.diagnosticConflictRate === null ? (
                                                        <span className="text-slate-500 text-[10px]">N/A (Pre-4E)</span>
                                                    ) : (
                                                        <span className={s.diagnosticConflictRate > 0 ? 'text-amber-400 font-semibold' : 'text-slate-400'}>
                                                            {s.diagnosticConflictRate.toFixed(1)}%
                                                        </span>
                                                    )}
                                                </td>

                                                <td className="py-2.5 px-3 text-right text-slate-300">{s.avgInterventions.toFixed(1)}</td>
                                                <td className="py-2.5 px-3 text-right text-slate-300">{s.avgDowntime.toFixed(1)}d</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Run Browser & Deep-Dive Rationale Inspector */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Run List */}
                        <div className="border border-slate-800 rounded-lg p-4 bg-slate-950/40 space-y-3">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                                <span>Individual Runs ({runs.length})</span>
                                <span className="text-[10px] text-slate-500">Click to inspect rationale trace</span>
                            </h3>
                            <div className="max-h-96 overflow-y-auto space-y-1.5 pr-1 font-mono text-xs">
                                {runs.map((r, i) => {
                                    const isSelected = selectedRun === r;
                                    const hasDecisionConflict = r.decisionConflict === true;
                                    const hasDiagConflict = r.diagnosticConflict === true && !hasDecisionConflict;

                                    return (
                                        <div
                                            key={`${r.experimentId}-${i}`}
                                            onClick={() => setSelectedRun(r)}
                                            className={`p-2.5 rounded border cursor-pointer transition-all flex items-center justify-between ${
                                                isSelected 
                                                    ? 'border-emerald-500 bg-emerald-950/30' 
                                                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                                            }`}
                                        >
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-sans font-medium text-slate-200 text-xs">{r.policyId}</span>
                                                    {r.decisionActionPosture && (
                                                        <span className={`px-1.5 py-0.2 rounded text-[10px] uppercase font-sans ${
                                                            r.decisionActionPosture === 'Act' ? 'bg-rose-900/60 text-rose-300' :
                                                            r.decisionActionPosture === 'Escalate' ? 'bg-amber-900/60 text-amber-300' :
                                                            r.decisionActionPosture === 'Prepare' ? 'bg-blue-900/60 text-blue-300' :
                                                            r.decisionActionPosture === 'Investigate' ? 'bg-purple-900/60 text-purple-300' :
                                                            'bg-slate-800 text-slate-400'
                                                        }`}>
                                                            {r.decisionActionPosture}
                                                        </span>
                                                    )}
                                                    {r.diagnosticActionPosture && !r.decisionActionPosture && (
                                                        <span className="px-1.5 py-0.2 rounded text-[9px] uppercase font-sans bg-slate-800 text-slate-400 border border-slate-700">
                                                            Diag: {r.diagnosticActionPosture}
                                                        </span>
                                                    )}
                                                    {hasDecisionConflict && (
                                                        <span className="px-1 py-0.2 rounded text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                                            DECISION CONFLICT
                                                        </span>
                                                    )}
                                                    {hasDiagConflict && (
                                                        <span className="px-1 py-0.2 rounded text-[9px] bg-slate-800 text-slate-400 border border-slate-700">
                                                            DIAG CONFLICT
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[10px] text-slate-400 space-y-0.5">
                                                    {r.requestedUrgencyCondition?.conditionName ? (
                                                        <span className="text-slate-300 font-medium">{r.requestedUrgencyCondition.conditionName} · </span>
                                                    ) : null}
                                                    <span>urgency: {r.decisionUrgencyIndicator?.toFixed(0) || 'N/A'} ({r.requestedUrgencyCondition?.urgencyBand || r.rationaleTrace?.urgencyBand || 'LOW'})</span>
                                                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                                        <span>Req: <strong className={r.requestedReliabilityCondition === 'High' ? 'text-emerald-400' : 'text-amber-400'}>{r.requestedReliabilityCondition || r.requestedUrgencyCondition?.reliabilityCondition || 'N/A'}</strong></span>
                                                        <span className="text-slate-500">→</span>
                                                        <span>Actual: <strong className={(r.actualEpistemicReliabilityBand || r.epistemicReliabilityLevel) === 'High' ? 'text-emerald-400' : (r.actualEpistemicReliabilityBand || r.epistemicReliabilityLevel) === 'Low' ? 'text-amber-400' : 'text-slate-400'}>{r.actualEpistemicReliabilityBand || r.epistemicReliabilityLevel || 'N/A'}</strong> ({r.actualEpistemicReliabilityScore ?? r.epistemicReliabilityScore ?? 'N/A'}{typeof (r.actualEpistemicReliabilityScore ?? r.epistemicReliabilityScore) === 'number' ? '/100' : ''})</span>
                                                        {r.isReliabilityConditionMet !== undefined && (
                                                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-sans ${
                                                                r.isReliabilityConditionMet 
                                                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' 
                                                                    : 'bg-rose-950 text-rose-300 border border-rose-800'
                                                            }`}>
                                                                {r.isReliabilityConditionMet ? 'Integrity ✓' : 'Divergent ⚠'}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="text-right">
                                                <span className={`text-[10px] font-sans px-1.5 py-0.5 rounded ${
                                                    r.metrics?.isFailed ? 'bg-rose-950 text-rose-400' : 'bg-emerald-950 text-emerald-400'
                                                }`}>
                                                    {r.metrics?.isFailed ? 'Failed' : 'Survived'}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Rationale Trace Deep Inspector */}
                        <div className="border border-slate-800 rounded-lg p-4 bg-slate-950/40 space-y-4">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Search className="w-3.5 h-3.5 text-emerald-400" />
                                Rationale Trace & Epistemic Audit
                            </h3>

                            {selectedRun ? (
                                <div className="space-y-4 text-xs">
                                    {/* Action Posture & Conflict Banner */}
                                    {selectedRun.decisionConflict && (
                                        <div className="p-3 bg-amber-950/40 border border-amber-800/80 rounded-lg text-amber-200 space-y-1">
                                            <div className="flex items-center gap-1.5 font-semibold">
                                                <AlertTriangle className="w-4 h-4 text-amber-400" />
                                                Active Urgency-Epistemic Conflict (Modulated Decision)
                                            </div>
                                            <p className="text-[11px] text-amber-300/80">
                                                {selectedRun.rationaleTrace?.conflictDescription || 'High decision urgency with low data reliability. Posture elevated to Escalate to protect against irreversible false intervention.'}
                                            </p>
                                        </div>
                                    )}

                                    {selectedRun.diagnosticConflict && !selectedRun.decisionConflict && (
                                        <div className="p-3 bg-slate-900 border border-slate-700 rounded-lg text-slate-300 space-y-1">
                                            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                                                <AlertTriangle className="w-4 h-4 text-amber-400" />
                                                Diagnostic Conflict Detected (Decision Modulation Ablated)
                                            </div>
                                            <p className="text-[11px] text-slate-400">
                                                Analytical posture detected Escalate condition, but epistemic decision modulation is disabled. Decision was made using standard Stage 4D urgency-only weights.
                                            </p>
                                        </div>
                                    )}

                                    {selectedRun.requestedUrgencyCondition && (
                                        <div className="space-y-2">
                                            <div className="p-2.5 bg-slate-900 border border-slate-800 rounded text-[11px] flex items-center justify-between">
                                                <span className="text-slate-400">Experimental Condition:</span>
                                                <span className="font-semibold text-emerald-400">
                                                    {selectedRun.requestedUrgencyCondition.conditionName} ({selectedRun.requestedUrgencyCondition.urgencyBand} Urgency × {selectedRun.requestedReliabilityCondition || selectedRun.requestedUrgencyCondition.reliabilityCondition} Reliability)
                                                </span>
                                            </div>

                                            {/* Dedicated Condition Integrity Card */}
                                            <div className="p-3 bg-slate-900/90 border border-slate-800 rounded-lg space-y-2 text-[11px]">
                                                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                                                    <span className="text-slate-400 font-semibold uppercase text-[10px] flex items-center gap-1.5">
                                                        <Scale className="w-3.5 h-3.5 text-emerald-400" />
                                                        Condition Integrity Validation
                                                    </span>
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 ${
                                                        selectedRun.isReliabilityConditionMet
                                                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                                            : 'bg-rose-950 text-rose-300 border border-rose-800'
                                                    }`}>
                                                        {selectedRun.isReliabilityConditionMet ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <AlertTriangle className="w-3 h-3 text-rose-400" />}
                                                        {selectedRun.isReliabilityConditionMet ? 'Integrity Verified' : 'Divergent Result'}
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2 text-[11px]">
                                                    <div className="bg-slate-950 p-2 rounded border border-slate-800/80">
                                                        <span className="text-[10px] text-slate-400 block uppercase font-medium">Experimental Setup (Requested)</span>
                                                        <div className="mt-1 font-semibold text-slate-200">
                                                            Reliability: <strong className={selectedRun.requestedReliabilityCondition === 'High' ? 'text-emerald-400' : 'text-amber-400'}>{selectedRun.requestedReliabilityCondition || selectedRun.requestedUrgencyCondition.reliabilityCondition}</strong>
                                                        </div>
                                                        <span className="text-[10px] text-slate-500 block mt-0.5">Input condition configuration</span>
                                                    </div>
                                                    <div className="bg-slate-950 p-2 rounded border border-slate-800/80">
                                                        <span className="text-[10px] text-slate-400 block uppercase font-medium">Autonomous Measurement (Actual)</span>
                                                        <div className="mt-1 font-semibold text-slate-200">
                                                            Band: <strong className={(selectedRun.actualEpistemicReliabilityBand || selectedRun.epistemicReliabilityLevel) === 'High' ? 'text-emerald-400' : (selectedRun.actualEpistemicReliabilityBand || selectedRun.epistemicReliabilityLevel) === 'Low' ? 'text-amber-400' : 'text-slate-400'}>{selectedRun.actualEpistemicReliabilityBand || selectedRun.epistemicReliabilityLevel || 'N/A'}</strong> ({selectedRun.actualEpistemicReliabilityScore ?? selectedRun.epistemicReliabilityScore ?? 'N/A'})
                                                        </div>
                                                        <span className="text-[10px] text-slate-500 block mt-0.5">Measured epistemic composite</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                                        <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                                            <span className="text-slate-400 block">Decision Posture:</span>
                                            <span className="text-sm font-bold text-emerald-400">{selectedRun.decisionActionPosture || (selectedRun.policyId === 'aegis-stage4d-v0.1' ? 'None (Stage 4D)' : 'Not Used (Ablation)')}</span>
                                        </div>
                                        <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                                            <span className="text-slate-400 block">Diagnostic Posture:</span>
                                            <span className="text-sm font-bold text-slate-300">{selectedRun.diagnosticActionPosture || 'None (Stage 4D)'}</span>
                                        </div>
                                        <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                                            <span className="text-slate-400 block">Decision Urgency:</span>
                                            <span className="text-sm font-bold text-slate-200">
                                                {selectedRun.decisionUrgencyIndicator?.toFixed(0) || 'N/A'} / 100
                                                <span className="text-xs text-slate-400 font-normal ml-1">({selectedRun.rationaleTrace?.resultingUrgencyBand || selectedRun.rationaleTrace?.urgencyBand || 'LOW'})</span>
                                            </span>
                                            {selectedRun.controlledUrgency !== undefined && (
                                                <span className="text-[10px] text-emerald-400 block mt-0.5 font-mono">
                                                    Controlled Input: {selectedRun.controlledUrgency}
                                                </span>
                                            )}
                                        </div>
                                        <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                                            <span className="text-slate-400 block">Epistemic Reliability:</span>
                                            <span className="text-sm font-bold text-slate-200">
                                                {selectedRun.epistemicReliabilityLevel || 'N/A'} {selectedRun.epistemicReliabilityScore !== null && selectedRun.epistemicReliabilityScore !== undefined ? `(${selectedRun.epistemicReliabilityScore}/100)` : ''}
                                            </span>
                                        </div>
                                        <div className="bg-slate-900 p-2.5 rounded border border-slate-800 col-span-2">
                                            <span className="text-slate-400 block">First Decision Action:</span>
                                            <span className="text-sm font-bold text-slate-200">{selectedRun.firstDecisionType || 'Monitor'}</span>
                                        </div>
                                    </div>

                                    {/* Detailed Posture Guidance */}
                                    {selectedRun.rationaleTrace?.actionPosture && (
                                        <div className="bg-slate-900/80 p-3 rounded border border-slate-800 space-y-1.5">
                                            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Analytical Posture Justification</span>
                                            <p className="text-slate-300 text-[11px]">
                                                {selectedRun.rationaleTrace.actionPosture.postureJustification}
                                            </p>
                                            <div className="pt-1 text-[11px] text-emerald-400 flex items-start gap-1">
                                                <ArrowRight className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                                                <span><strong>Focus:</strong> {selectedRun.rationaleTrace.actionPosture.recommendedPostureFocus}</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Epistemic Component Breakdown */}
                                    {selectedRun.rationaleTrace?.epistemicReliability && (
                                        <div className="bg-slate-900/80 p-3 rounded border border-slate-800 space-y-2">
                                            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Epistemic Reliability Contributors</span>
                                            <div className="grid grid-cols-3 gap-2 text-[10px]">
                                                <div>Coverage: <span className="font-mono text-slate-200">{(selectedRun.rationaleTrace.epistemicReliability.sensorCoverage * 100).toFixed(0)}%</span></div>
                                                <div>Agreement: <span className="font-mono text-slate-200">{selectedRun.rationaleTrace.epistemicReliability.evidenceAgreement}</span></div>
                                                <div>State Unc: <span className="font-mono text-slate-200">{selectedRun.rationaleTrace.epistemicReliability.stateUncertainty}</span></div>
                                                <div>Pred Unc: <span className="font-mono text-slate-200">{selectedRun.rationaleTrace.epistemicReliability.predictionUncertainty}</span></div>
                                                <div>Stability: <span className="font-mono text-slate-200">{selectedRun.rationaleTrace.epistemicReliability.predictionStability}</span></div>
                                                <div>Missing Data: <span className="font-mono text-slate-200">{(selectedRun.rationaleTrace.epistemicReliability.missingDataDensity * 100).toFixed(0)}%</span></div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Transformed Weights */}
                                    {selectedRun.rationaleTrace?.normalizedWeights && (
                                        <div className="bg-slate-900/80 p-3 rounded border border-slate-800 space-y-2">
                                            <span className="text-[10px] font-semibold uppercase text-slate-400 block">Normalized Decision Dimension Weights</span>
                                            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                                                {Object.entries(selectedRun.rationaleTrace.normalizedWeights).map(([dim, w]) => (
                                                    <div key={dim} className="flex justify-between border-b border-slate-800 pb-0.5">
                                                        <span className="text-slate-400 font-sans">{dim}:</span>
                                                        <span className="text-slate-200">{((w as number) * 100).toFixed(1)}%</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Evaluation Ground Truth (explicitly marked research-only) */}
                                    <div className="p-2.5 bg-slate-950 rounded border border-slate-800/80 text-[10px] text-slate-500 font-mono">
                                        <div className="text-slate-400 font-sans font-semibold mb-1">[RESEARCH ONLY] Outcome Quality:</div>
                                        <div>Final Ground Truth Degradation: {(selectedRun.metrics as any)?.finalDegradation?.toFixed(3) ?? 'N/A'}</div>
                                        <div>Peak Degradation: {selectedRun.metrics?.peakDegradation?.toFixed(3) ?? 'N/A'}</div>
                                        <div>Downtime Incurred: {selectedRun.metrics?.maintenanceDowntime ?? 0} days</div>
                                    </div>
                                </div>
                            ) : (
                                <div className="h-64 flex flex-col items-center justify-center text-slate-500 text-xs text-center p-4">
                                    <Eye className="w-6 h-6 mb-2 opacity-40" />
                                    <span>Select any run from the list to view its complete epistemic reliability breakdown, action posture, and decision weights.</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
