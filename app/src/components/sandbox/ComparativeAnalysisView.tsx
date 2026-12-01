import React, { useState } from 'react';
import { ComparativeExperimentRun } from '../../domain/policy';
import { SimulationConfig } from '../../simulation/models';
import { ComparativeExperimentRunner } from '../../evaluation/comparativeExperiment';
import { AegisBaselinePolicy } from '../../evaluation/policies/aegisBaseline';
import { ReactivePolicy } from '../../evaluation/policies/reactive';
import { ThresholdPolicy } from '../../evaluation/policies/threshold';
import { PredictionOnlyPolicy } from '../../evaluation/policies/predictionOnly';

export function ComparativeAnalysisView({ currentConfig }: { currentConfig: SimulationConfig }) {
    const [runs, setRuns] = useState<ComparativeExperimentRun[]>([]);
    const [isRunning, setIsRunning] = useState(false);

    const runExperiment = async () => {
        setIsRunning(true);
        try {
            const policies = [
                new AegisBaselinePolicy(),
                new ReactivePolicy(),
                new ThresholdPolicy(),
                new PredictionOnlyPolicy()
            ];
            
            // Run 60 days to ensure evaluation window (20 days) completes for interventions
            const results = await ComparativeExperimentRunner.runMatchedGroup('group-1', currentConfig, policies, 60);
            setRuns(results);
        } catch (e) {
            console.error('Experiment failed', e);
        }
        setIsRunning(false);
    };

    return (
        <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm mt-6">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-sm font-semibold text-zinc-900">Comparative Decision Effectiveness (Stage 4C)</h2>
                <button 
                    onClick={runExperiment}
                    disabled={isRunning}
                    className="bg-zinc-900 text-white px-3 py-1 text-xs font-semibold rounded hover:bg-zinc-800 disabled:opacity-50"
                >
                    {isRunning ? 'Running Experiment...' : 'Run Comparative Experiment'}
                </button>
            </div>
            
            {runs.length === 0 ? (
                <div className="text-sm text-zinc-500 italic">No comparative runs available. Click run to execute policies against the current scenario.</div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                        <thead>
                            <tr className="border-b border-zinc-200 text-zinc-500 font-medium">
                                <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Metric</th>
                                {runs.map(r => (
                                    <th key={r.policyId} className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">
                                        {r.policyId}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="text-zinc-800">
                            <tr className="border-b border-zinc-100">
                                <td className="py-2 pr-4 font-semibold text-xs">Failure Day</td>
                                {runs.map(r => <td key={r.policyId} className={`py-2 pr-4 ${r.failureDay ? 'text-red-600' : ''}`}>{r.failureDay || 'N/A'}</td>)}
                            </tr>
                            <tr className="border-b border-zinc-100">
                                <td className="py-2 pr-4 font-semibold text-xs">Intervention Day</td>
                                {runs.map(r => <td key={r.policyId} className="py-2 pr-4">{r.interventionDay || 'N/A'}</td>)}
                            </tr>
                            <tr className="border-b border-zinc-100">
                                <td className="py-2 pr-4 font-semibold text-xs">Final Degradation</td>
                                {runs.map(r => <td key={r.policyId} className="py-2 pr-4">{r.metrics?.finalDegradation?.toFixed(4) || 'N/A'}</td>)}
                            </tr>
                            <tr className="border-b border-zinc-100">
                                <td className="py-2 pr-4 font-semibold text-xs">Peak Degradation</td>
                                {runs.map(r => <td key={r.policyId} className="py-2 pr-4">{r.metrics?.peakDegradation?.toFixed(4) || 'N/A'}</td>)}
                            </tr>
                            <tr className="border-b border-zinc-100">
                                <td className="py-2 pr-4 font-semibold text-xs">Downtime (Days)</td>
                                {runs.map(r => <td key={r.policyId} className="py-2 pr-4">{r.metrics?.maintenanceDowntime || 0}</td>)}
                            </tr>
                            <tr className="border-b border-zinc-100">
                                <td className="py-2 pr-4 font-semibold text-xs">Simulated Effect (Reduction)</td>
                                {runs.map(r => <td key={r.policyId} className="py-2 pr-4 text-emerald-600 font-mono">
                                    {r.metrics?.simulatedInterventionEffect ? `-${r.metrics.simulatedInterventionEffect.toFixed(4)}` : 'N/A'}
                                </td>)}
                            </tr>
                            <tr className="border-b border-zinc-100">
                                <td className="py-2 pr-4 font-semibold text-xs">Outcome Classification</td>
                                {runs.map(r => <td key={r.policyId} className="py-2 pr-4">
                                    <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded border ${
                                        r.classification === 'Improved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                        r.classification === 'Deteriorated' || r.classification === 'Failed' ? 'bg-red-50 text-red-700 border-red-200' :
                                        r.classification === 'Stable' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                        'bg-zinc-100 text-zinc-600 border-zinc-200'
                                    }`}>
                                        {r.classification || 'N/A'}
                                    </span>
                                </td>)}
                            </tr>
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
