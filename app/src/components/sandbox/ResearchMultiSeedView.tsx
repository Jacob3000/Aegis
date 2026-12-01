import React, { useState } from 'react';
import { ComparativeExperimentRun } from '../../domain/policy';
import { SimulationConfig } from '../../simulation/models';
import { ComparativeExperimentRunner } from '../../evaluation/comparativeExperiment';
import { AegisBaselinePolicy } from '../../evaluation/policies/aegisBaseline';
import { ReactivePolicy } from '../../evaluation/policies/reactive';
import { ThresholdPolicy } from '../../evaluation/policies/threshold';
import { PredictionOnlyPolicy } from '../../evaluation/policies/predictionOnly';

export function ResearchMultiSeedView({ currentConfig }: { currentConfig: SimulationConfig }) {
    const [runs, setRuns] = useState<ComparativeExperimentRun[]>([]);
    const [isRunning, setIsRunning] = useState(false);
    const [activeTab, setActiveTab] = useState<'acceleration' | 'highload' | 'dropout'>('acceleration');
    
    const [selectedAegisRun, setSelectedAegisRun] = useState<ComparativeExperimentRun | null>(null);

    const runAccelerationSweep = async () => {
        setIsRunning(true);
        try {
            const policies = [
                new AegisBaselinePolicy(),
                new ReactivePolicy(),
                new ThresholdPolicy(),
                new PredictionOnlyPolicy()
            ];
            
            // 20 seeds for memory and speed purposes in preview
            const seeds = Array.from({length: 20}, (_, i) => i + 1);
            const pValues = [1.5, 1.8, 2.0, 2.2, 2.5];
            
            const results = await ComparativeExperimentRunner.runAccelerationSweep('accel-sweep', currentConfig, pValues, seeds, policies, 60);
            setRuns(results);
        } catch (e) {
            console.error('Experiment failed', e);
        }
        setIsRunning(false);
    };

    const runHighLoadControl = async () => {
        setIsRunning(true);
        try {
            const policies = [
                new AegisBaselinePolicy(),
                new ReactivePolicy(),
                new ThresholdPolicy(),
                new PredictionOnlyPolicy()
            ];
            
            const seeds = Array.from({length: 20}, (_, i) => i + 101);
            const hlConfig = { ...currentConfig, baseLoad: 120, k: 0.005, p: 1.0 };
            
            const results = await ComparativeExperimentRunner.runMultiSeedGroup('hl-control', hlConfig, seeds, policies, 60);
            setRuns(results);
        } catch (e) {
            console.error('Experiment failed', e);
        }
        setIsRunning(false);
    };

    const runDropoutControl = async () => {
        setIsRunning(true);
        try {
            const policies = [
                new AegisBaselinePolicy(),
                new ReactivePolicy(),
                new ThresholdPolicy(),
                new PredictionOnlyPolicy()
            ];
            
            const seeds = Array.from({length: 20}, (_, i) => i + 201);
            const dropConfig = { ...currentConfig, noiseLevels: { vibration: 0.1, temperature: 0.1, speed: 0.1, stress: 0.1, load: 0.1, power: 0.1 }, sensorRates: { vibration: 0.5, temperature: 0.5, speed: 0.5, stress: 0.5, load: 0.5, power: 0.5 } as any };
            
            const results = await ComparativeExperimentRunner.runMultiSeedGroup('dropout-control', dropConfig, seeds, policies, 60);
            setRuns(results);
        } catch (e) {
            console.error('Experiment failed', e);
        }
        setIsRunning(false);
    };

    const aggregateMetrics = () => {
        const aggregated: Record<string, any> = {};
        const policyIds = ['aegis-baseline', 'reactive-v0.1', 'threshold-v0.1', 'prediction-only-v0.1'];
        
        policyIds.forEach(pId => {
            const policyRuns = runs.filter(r => r.policyId === pId);
            if (policyRuns.length === 0) return;
            
            const failures = policyRuns.filter(r => r.metrics?.isFailed);
            
            let totalInfoRequests = 0;
            let monitorCount = 0;
            let inspectCount = 0;
            let maintCount = 0;
            
            policyRuns.forEach(r => {
                totalInfoRequests += (r.numberOfInformationRequests || 0);
                monitorCount += (r.actionDistribution?.['Monitor'] || 0);
                inspectCount += (r.actionDistribution?.['Inspection'] || r.actionDistribution?.['Information Gathering'] || 0);
                maintCount += (r.actionDistribution?.['Physical Intervention'] || 0);
            });
            
            const totalActions = monitorCount + inspectCount + maintCount;
            
            const interventions = policyRuns.map(r => r.interventionDay).filter(d => d !== undefined) as number[];
            interventions.sort((a,b) => a-b);
            const medianIntervention = interventions.length > 0 ? interventions[Math.floor(interventions.length/2)] : 'N/A';
            
            const peakDegs = policyRuns.map(r => r.metrics?.peakDegradation || 0).sort((a,b) => a-b);
            const medianPeak = peakDegs.length > 0 ? peakDegs[Math.floor(peakDegs.length/2)] : 0;
            
            aggregated[pId] = {
                failureRate: (failures.length / policyRuns.length) * 100,
                medianIntervention,
                medianPeak,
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
                <h2 className="text-lg font-semibold text-zinc-900">Stage 4C.1 Research Sweep</h2>
            </div>
            
            <div className="flex space-x-4 mb-6">
                <button 
                    className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'acceleration' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`}
                    onClick={() => setActiveTab('acceleration')}
                >
                    Acceleration Sweep
                </button>
                <button 
                    className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'highload' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`}
                    onClick={() => setActiveTab('highload')}
                >
                    High-Load Control
                </button>
                <button 
                    className={`px-3 py-1.5 text-xs font-semibold rounded \${activeTab === 'dropout' ? 'bg-indigo-50 text-indigo-700' : 'bg-zinc-100 text-zinc-600'}`}
                    onClick={() => setActiveTab('dropout')}
                >
                    Sensor-Dropout Control
                </button>
            </div>
            
            <div className="mb-6">
                <button 
                    onClick={() => {
                        if(activeTab === 'acceleration') runAccelerationSweep();
                        if(activeTab === 'highload') runHighLoadControl();
                        if(activeTab === 'dropout') runDropoutControl();
                    }}
                    disabled={isRunning}
                    className="bg-zinc-900 text-white px-4 py-2 text-sm font-semibold rounded hover:bg-zinc-800 disabled:opacity-50"
                >
                    {isRunning ? 'Running Experiment (20-100 seeds)...' : 'Run Experiment Suite'}
                </button>
            </div>
            
            {Object.keys(aggregated).length > 0 && (
                <div className="space-y-6">
                    <h3 className="font-semibold text-sm border-b pb-2">Aggregated Results ({runs.length} isolated runs)</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                            <thead>
                                <tr className="border-b border-zinc-200 text-zinc-500 font-medium">
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Policy</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Failure Rate</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Median Intervention</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Median Peak Deg.</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Avg Info Requests</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Monitor %</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Info Gathering %</th>
                                    <th className="pb-2 pr-4 font-mono uppercase text-[10px] tracking-wider">Maint %</th>
                                </tr>
                            </thead>
                            <tbody className="text-zinc-800">
                                {Object.keys(aggregated).map(pId => (
                                    <tr key={pId} className="border-b border-zinc-100">
                                        <td className="py-2 pr-4 font-semibold text-xs">{pId}</td>
                                        <td className={`py-2 pr-4 \${aggregated[pId].failureRate > 0 ? 'text-red-600' : ''}`}>{aggregated[pId].failureRate.toFixed(1)}%</td>
                                        <td className="py-2 pr-4">{aggregated[pId].medianIntervention}</td>
                                        <td className="py-2 pr-4">{aggregated[pId].medianPeak.toFixed(3)}</td>
                                        <td className="py-2 pr-4">{aggregated[pId].infoRequests.toFixed(1)}</td>
                                        <td className="py-2 pr-4 text-zinc-500">{aggregated[pId].actionDist['Monitor'].toFixed(1)}%</td>
                                        <td className="py-2 pr-4 text-blue-600">{aggregated[pId].actionDist['Information Gathering'].toFixed(1)}%</td>
                                        <td className="py-2 pr-4 text-emerald-600">{aggregated[pId].actionDist['Physical Intervention'].toFixed(1)}%</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    
                    <div>
                        <h3 className="font-semibold text-sm border-b pb-2 mb-2">Aegis Rationale Trace (Sample)</h3>
                        {runs.filter(r => r.policyId === 'aegis-baseline' && r.rationaleTrace).slice(0,1).map(r => (
                            <div key={r.experimentId} className="bg-zinc-50 p-4 rounded text-xs font-mono space-y-2">
                                <div><strong>Seed:</strong> {r.seed} | <strong>First Action:</strong> {r.firstDecisionType}</div>
                                <div><strong>Urgency Indicator (Research):</strong> {r.decisionUrgencyIndicator?.toFixed(2)}</div>
                                <div><strong>Decision Window:</strong> {r.decisionWindow?.toFixed(1)} days</div>
                                <div><strong>Selected Alt:</strong> {r.rationaleTrace?.alternativeId}</div>
                                <div><strong>Aggregate Score:</strong> {r.rationaleTrace?.aggregateScore?.toFixed(2)}</div>
                                <div className="mt-2"><strong>Dimensions:</strong></div>
                                <ul className="pl-4 space-y-1">
                                    {r.rationaleTrace?.dimensions && Object.values(r.rationaleTrace.dimensions).map((d: any) => (
                                        <li key={d.name}>{d.name}: {d.score.toFixed(1)} (w: {d.weight})</li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
