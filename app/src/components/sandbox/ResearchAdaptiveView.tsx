import React, { useState } from 'react';
import { ComparativeExperimentRun } from '../../domain/policy';
import { SimulationConfig } from '../../simulation/models';
import { ComparativeExperimentRunner } from '../../evaluation/comparativeExperiment';
import { AegisBaselinePolicy } from '../../evaluation/policies/aegisBaseline';
import { AegisAdaptivePolicy } from '../../evaluation/policies/aegisAdaptive';
import { ReactivePolicy } from '../../evaluation/policies/reactive';
import { ThresholdPolicy } from '../../evaluation/policies/threshold';
import { PredictionOnlyPolicy } from '../../evaluation/policies/predictionOnly';

export function ResearchAdaptiveView({ currentConfig }: { currentConfig: SimulationConfig }) {
    const [runs, setRuns] = useState<ComparativeExperimentRun[]>([]);
    const [isRunning, setIsRunning] = useState(false);
    const [activeTab, setActiveTab] = useState<'acceleration' | 'ablation' | 'highload' | 'dropout' | 'conflicting'>('acceleration');
    
    const [selectedRun, setSelectedRun] = useState<ComparativeExperimentRun | null>(null);

    const getPoliciesForTab = () => {
        if (activeTab === 'ablation') {
            return [
                new AegisBaselinePolicy(),
                new AegisAdaptivePolicy(), // with civ
                new AegisAdaptivePolicy({ useContextualInfoValue: false })
            ];
        }
        return [
            new AegisBaselinePolicy(),
            new AegisAdaptivePolicy(),
            new ReactivePolicy(),
            new ThresholdPolicy(),
            new PredictionOnlyPolicy()
        ];
    };

    const runSuite = async (tab: typeof activeTab) => {
        setIsRunning(true);
        try {
            const policies = getPoliciesForTab();
            let results: ComparativeExperimentRun[] = [];

            if (tab === 'acceleration') {
                const seeds = Array.from({length: 20}, (_, i) => i + 1);
                const pValues = [1.5, 1.8, 2.0, 2.2, 2.5];
                results = await ComparativeExperimentRunner.runAccelerationSweep('accel-sweep-adaptive', currentConfig, pValues, seeds, policies, 60);
            } else if (tab === 'ablation') {
                const seeds = Array.from({length: 20}, (_, i) => i + 1);
                results = await ComparativeExperimentRunner.runMultiSeedGroup('ablation', currentConfig, seeds, policies, 60);
            } else if (tab === 'highload') {
                const seeds = Array.from({length: 20}, (_, i) => i + 101);
                const hlConfig = { ...currentConfig, baseLoad: 120, k: 0.005, p: 1.0 };
                results = await ComparativeExperimentRunner.runMultiSeedGroup('hl-control-adaptive', hlConfig, seeds, policies, 60);
            } else if (tab === 'dropout') {
                const seeds = Array.from({length: 20}, (_, i) => i + 201);
                const dropConfig = { ...currentConfig, noiseLevels: { vibration: 0.1, temperature: 0.1, speed: 0.1, stress: 0.1, load: 0.1, power: 0.1 }, sensorRates: { vibration: 0.5, temperature: 0.5, speed: 0.5, stress: 0.5, load: 0.5, power: 0.5 } as any };
                results = await ComparativeExperimentRunner.runMultiSeedGroup('dropout-control-adaptive', dropConfig, seeds, policies, 60);
            } else if (tab === 'conflicting') {
                const seeds = Array.from({length: 20}, (_, i) => i + 301);
                const conflictConfig = { ...currentConfig, noiseLevels: { vibration: 0.2, temperature: 0.01, speed: 0.01, stress: 0.2, load: 0.01, power: 0.01 } };
                results = await ComparativeExperimentRunner.runMultiSeedGroup('conflict-control-adaptive', conflictConfig, seeds, policies, 60);
            }
            
            setRuns(results);
            setSelectedRun(null);
        } catch (e) {
            console.error('Experiment failed', e);
        }
        setIsRunning(false);
    };

    const aggregateMetrics = () => {
        const aggregated: Record<string, any> = {};
        const policyIds = [...new Set(runs.map(r => r.policyId))];
        
        policyIds.forEach(pId => {
            const policyRuns = runs.filter(r => r.policyId === pId);
            if (policyRuns.length === 0) return;
            
            const failures = policyRuns.filter(r => r.metrics?.isFailed);
            
            let totalInfoRequests = 0;
            let monitorCount = 0;
            let inspectCount = 0;
            let maintCount = 0;
            let totalDowntime = 0;
            
            policyRuns.forEach(r => {
                totalInfoRequests += (r.numberOfInformationRequests || 0);
                monitorCount += (r.actionDistribution?.['Monitor'] || 0);
                inspectCount += (r.actionDistribution?.['Inspection'] || r.actionDistribution?.['Information Gathering'] || 0);
                maintCount += (r.actionDistribution?.['Physical Intervention'] || 0);
                totalDowntime += (r.metrics?.maintenanceDowntime || 0);
            });
            
            const totalActions = monitorCount + inspectCount + maintCount;
            
            const interventions = policyRuns.map(r => r.interventionDay).filter(d => d !== undefined) as number[];
            interventions.sort((a,b) => a-b);
            const medianIntervention = interventions.length > 0 ? interventions[Math.floor(interventions.length/2)] : 'N/A';
            
            const peakDegs = policyRuns.map(r => r.metrics?.peakDegradation || 0).sort((a,b) => a-b);
            const medianPeak = peakDegs.length > 0 ? peakDegs[Math.floor(peakDegs.length/2)] : 0;
            
            aggregated[pId as string] = {
                failureRate: (failures.length / policyRuns.length) * 100,
                medianIntervention,
                medianPeak,
                avgDowntime: totalDowntime / policyRuns.length,
                infoRequests: totalInfoRequests / policyRuns.length,
                actionDist: {
                    Monitor: totalActions > 0 ? (monitorCount / totalActions) * 100 : 0,
                    'Information Gathering': totalActions > 0 ? (inspectCount / totalActions) * 100 : 0,
                    'Physical Intervention': totalActions > 0 ? (maintCount / totalActions) * 100 : 0
                }
            };
        });
        
        return aggregated;
    };

    const aggregated = aggregateMetrics();

    return (
        <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm mt-6">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-zinc-900">Stage 4D: Adaptive Decision Weighting</h2>
            </div>
            
            <div className="flex flex-wrap gap-2 mb-6 border-b pb-4 border-zinc-100">
                <button className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'acceleration' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`} onClick={() => setActiveTab('acceleration')}>Acceleration Sweep</button>
                <button className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'ablation' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`} onClick={() => setActiveTab('ablation')}>Ablation (CIV)</button>
                <button className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'highload' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`} onClick={() => setActiveTab('highload')}>High-Load Control (Over-Reaction)</button>
                <button className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'dropout' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`} onClick={() => setActiveTab('dropout')}>Sensor Dropout</button>
                <button className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'conflicting' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`} onClick={() => setActiveTab('conflicting')}>Conflicting Evidence</button>
            </div>
            
            <div className="mb-6">
                <button 
                    onClick={() => runSuite(activeTab)}
                    disabled={isRunning}
                    className="bg-zinc-900 text-white px-4 py-2 text-sm font-semibold rounded hover:bg-zinc-800 disabled:opacity-50"
                >
                    {isRunning ? 'Running Experiment...' : 'Run Experiment Suite'}
                </button>
            </div>
            
            {Object.keys(aggregated).length > 0 && (
                <div className="space-y-6">
                    <h3 className="font-semibold text-sm border-b pb-2">Aggregated Outcome Quality ({runs.length} isolated runs)</h3>
                    <div className="overflow-x-auto mb-8">
                        <table className="w-full text-left text-sm border-collapse">
                            <thead>
                                <tr className="border-b border-zinc-200 text-zinc-500 font-medium">
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Policy</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Failure Rate</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Median Intervention</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Median Peak Deg.</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Avg Downtime</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Info Gathering %</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Maint %</th>
                                </tr>
                            </thead>
                            <tbody className="text-zinc-800">
                                {Object.keys(aggregated).map((pId: string) => (
                                    <tr key={pId} className="border-b border-zinc-100">
                                        <td className={`py-2 pr-4 font-semibold text-xs \${pId.includes('adaptive') ? 'text-indigo-600' : ''}`}>{pId}</td>
                                        <td className={`py-2 pr-4 \${aggregated[pId].failureRate > 0 ? 'text-red-600' : ''}`}>{aggregated[pId].failureRate.toFixed(1)}%</td>
                                        <td className="py-2 pr-4">{aggregated[pId].medianIntervention}</td>
                                        <td className="py-2 pr-4">{aggregated[pId].medianPeak.toFixed(3)}</td>
                                        <td className="py-2 pr-4">{aggregated[pId].avgDowntime.toFixed(1)} days</td>
                                        <td className="py-2 pr-4 text-blue-600">{aggregated[pId].actionDist['Information Gathering'].toFixed(1)}%</td>
                                        <td className="py-2 pr-4 text-emerald-600">{aggregated[pId].actionDist['Physical Intervention'].toFixed(1)}%</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    
                    <h3 className="font-semibold text-sm border-b pb-2 mb-2">Weight Transformation View (Adaptive Rationale)</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {runs.filter(r => r.policyId.includes('adaptive') && r.rationaleTrace).slice(0,2).map(r => (
                            <div key={r.experimentId} className="bg-zinc-50 p-4 rounded text-xs font-mono space-y-2 border border-zinc-200">
                                <div className="font-bold text-indigo-700 pb-2 border-b border-indigo-100">{r.policyId} (Seed {r.seed})</div>
                                <div><strong>Urgency Indicator:</strong> {r.decisionUrgencyIndicator?.toFixed(2)}</div>
                                <div><strong>Urgency Band:</strong> <span className="px-1.5 py-0.5 bg-zinc-200 rounded">{r.rationaleTrace?.urgencyBand}</span></div>
                                <div><strong>CIV:</strong> {r.rationaleTrace?.contextualInformationValue?.toFixed(2)}</div>
                                
                                <div className="mt-4 font-semibold">Weight Transformation (Base → Normalized)</div>
                                <table className="w-full text-left mt-1">
                                    <thead>
                                        <tr className="text-[10px] text-zinc-500 border-b border-zinc-200">
                                            <th>Dimension</th>
                                            <th>Base</th>
                                            <th>Norm</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {r.rationaleTrace?.baselineWeights && Object.keys(r.rationaleTrace.baselineWeights).map(dim => (
                                            <tr key={dim}>
                                                <td>{dim}</td>
                                                <td>{r.rationaleTrace.baselineWeights[dim].toFixed(2)}</td>
                                                <td className="font-bold text-indigo-600">{(r.rationaleTrace.normalizedWeights[dim] || 0).toFixed(2)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                
                                <div className="mt-4 pt-2 border-t border-zinc-200">
                                    <strong>Selected Alternative:</strong> {r.rationaleTrace?.alternativeId} <br/>
                                    <strong>New Score:</strong> {r.rationaleTrace?.aggregateScore?.toFixed(2)}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
