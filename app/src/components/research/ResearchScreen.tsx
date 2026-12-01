import React, { useState } from 'react';
import { PREDEFINED_SCENARIOS } from '../../experiment/scenarioLibrary';
import { ExperimentRunner } from '../../experiment/runner';
import { CharacterisationEngine } from '../../research/characterisation';
import { BaselineCharacterisation, FailureCase } from '../../research/models';
import { BarChart3, AlertTriangle, CheckCircle2, ChevronRight, Loader2, Info } from 'lucide-react';

export default function ResearchScreen() {
  const [characterisation, setCharacterisation] = useState<BaselineCharacterisation | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [activeTab, setActiveTab] = useState<'summary' | 'scenarios' | 'uncertainty' | 'robustness' | 'decisions' | 'failures'>('summary');
  const [selectedFailure, setSelectedFailure] = useState<FailureCase | null>(null);

  const runCharacterisation = () => {
    setIsRunning(true);
    
    setTimeout(() => {
      const runner = new ExperimentRunner();
      const charEngine = new CharacterisationEngine();
      const runs = [];
      
      for (const scenario of PREDEFINED_SCENARIOS) {
        for (let i = 0; i < 10; i++) {
          const seed = scenario.seed + i * 1000;
          const run = runner.runExperiment(scenario, seed);
          runs.push(run);
        }
      }
      
      const charResult = charEngine.characterise(runs);
      setCharacterisation(charResult);
      setIsRunning(false);
    }, 100);
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50 overflow-auto">
      <header className="bg-white border-b border-zinc-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600" />
            Baseline Characterisation (Stage 3H)
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Research analysis of deterministic Aegis v0.1 behaviour across 80 controlled scenarios.
          </p>
        </div>
        {!characterisation && !isRunning && (
          <button
            onClick={runCharacterisation}
            className="px-4 py-2 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors"
          >
            Run Baseline Characterisation
          </button>
        )}
        {isRunning && (
          <button disabled className="px-4 py-2 bg-indigo-400 text-white font-medium rounded-lg flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Running 80 Experiments...
          </button>
        )}
      </header>

      {characterisation && (
        <main className="p-6 max-w-7xl mx-auto w-full space-y-6">
          
          <div className="flex border-b border-zinc-200 overflow-x-auto hide-scrollbar">
            <button 
              onClick={() => setActiveTab('summary')}
              className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeTab === 'summary' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
            >
              Baseline Summary
            </button>
            <button 
              onClick={() => setActiveTab('scenarios')}
              className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeTab === 'scenarios' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
            >
              Scenario Details
            </button>
            <button 
              onClick={() => setActiveTab('uncertainty')}
              className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeTab === 'uncertainty' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
            >
              Uncertainty & Confidence
            </button>
            <button 
              onClick={() => setActiveTab('robustness')}
              className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeTab === 'robustness' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
            >
              Sensor Robustness
            </button>
            <button 
              onClick={() => setActiveTab('decisions')}
              className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeTab === 'decisions' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
            >
              Decisions
            </button>
            <button 
              onClick={() => setActiveTab('failures')}
              className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${activeTab === 'failures' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
            >
              Failure Cases ({characterisation.failureCases.length})
            </button>
          </div>

          {activeTab === 'summary' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-xl border border-zinc-200">
                  <p className="text-sm font-medium text-zinc-500 mb-1">Total Runs</p>
                  <p className="text-3xl font-semibold text-zinc-900">{characterisation.overallMetrics.totalRuns}</p>
                  <p className="text-xs text-zinc-400 mt-1">8 Scenarios × 10 Seeds</p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-zinc-200">
                  <p className="text-sm font-medium text-zinc-500 mb-1">Overall Est MAE</p>
                  <p className="text-3xl font-semibold text-zinc-900">{characterisation.overallMetrics.overallEstimationMAE.toFixed(3)}</p>
                  <p className="text-xs text-zinc-400 mt-1">Mean Absolute Error</p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-zinc-200">
                  <p className="text-sm font-medium text-zinc-500 mb-1">Overall Pred MAE</p>
                  <p className="text-3xl font-semibold text-zinc-900">{characterisation.overallMetrics.overallPredictionMAE.toFixed(3)}</p>
                  <p className="text-xs text-zinc-400 mt-1">Averaged across horizons</p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-zinc-200">
                  <p className="text-sm font-medium text-zinc-500 mb-1">Version</p>
                  <p className="text-3xl font-semibold text-zinc-900">{characterisation.characterisationVersion}</p>
                  <p className="text-xs text-zinc-400 mt-1">{new Date(characterisation.createdAt).toLocaleString()}</p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex items-center gap-2">
                  <Info className="w-5 h-5 text-indigo-600" />
                  <h2 className="font-semibold text-zinc-900">Research Findings</h2>
                </div>
                <div className="divide-y divide-zinc-100">
                  {characterisation.findings.map((f, i) => (
                    <div key={i} className="p-4 flex gap-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded self-start ${f.type === 'Observation' ? 'bg-blue-100 text-blue-800' : f.type === 'Interpretation' ? 'bg-purple-100 text-purple-800' : f.type === 'Hypothesis' ? 'bg-emerald-100 text-emerald-800' : 'bg-orange-100 text-orange-800'}`}>
                        {f.type}
                      </span>
                      <p className="text-sm text-zinc-700">{f.description}</p>
                    </div>
                  ))}
                  {characterisation.findings.length === 0 && (
                    <div className="p-4 text-sm text-zinc-500">No explicit findings generated by rule engine.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'scenarios' && (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-200">
                  <thead className="bg-zinc-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider">Scenario</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider">Est MAE</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider">Est Median</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider">Pred MAE (7d)</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider">Pred MAE (14d)</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider">Pred MAE (30d)</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider">Class Acc</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-zinc-200">
                    {characterisation.scenarioSummaries.map((s, i) => (
                      <tr key={i}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-zinc-900">{s.scenarioName}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-500">{s.estimationMetrics.mae.toFixed(3)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-500">{s.estimationMetrics.medianError?.toFixed(3) || '-'}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-500">{s.predictionMetricsByHorizon[7]?.mae.toFixed(3) || '-'}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-500">{s.predictionMetricsByHorizon[14]?.mae.toFixed(3) || '-'}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-500">{s.predictionMetricsByHorizon[30]?.mae.toFixed(3) || '-'}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-500">{(s.estimationMetrics.classificationAccuracy * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'uncertainty' && (
             <div className="space-y-6">
               <h2 className="text-lg font-medium text-zinc-900">Uncertainty & Confidence vs. Error</h2>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 {characterisation.scenarioSummaries.map(s => (
                   <div key={s.scenarioId} className="bg-white p-5 rounded-xl border border-zinc-200">
                     <h3 className="font-medium text-zinc-900 mb-4">{s.scenarioName}</h3>
                     
                     <div className="space-y-4">
                       <h4 className="text-xs font-semibold text-zinc-500 uppercase">By Horizon</h4>
                       {Object.keys(s.predictionMetricsByHorizon).map(h => (
                         <div key={h} className="flex justify-between items-center text-sm border-b border-zinc-100 pb-2">
                           <span className="text-zinc-600">{h}-Day Forecast</span>
                           <div className="text-right">
                             <span className="block text-zinc-900">Width: {s.predictionMetricsByHorizon[Number(h)]?.meanIntervalWidth.toFixed(3)}</span>
                             <span className="block text-xs text-zinc-500">Cov: {(s.predictionMetricsByHorizon[Number(h)]?.intervalCoverage * 100).toFixed(1)}%</span>
                           </div>
                         </div>
                       ))}
                       
                       <h4 className="text-xs font-semibold text-zinc-500 uppercase mt-4">By Confidence Level</h4>
                       {Object.keys(s.predictionMetricsByConfidence).map(c => (
                         <div key={c} className="flex justify-between items-center text-sm border-b border-zinc-100 pb-2">
                           <span className="text-zinc-600">{c}</span>
                           <div className="text-right">
                             <span className="block text-zinc-900">MAE: {s.predictionMetricsByConfidence[c]?.mae.toFixed(3)}</span>
                             <span className="block text-xs text-zinc-500">Max: {s.predictionMetricsByConfidence[c]?.maxError.toFixed(3)}</span>
                           </div>
                         </div>
                       ))}
                     </div>
                   </div>
                 ))}
               </div>
             </div>
          )}

          {activeTab === 'robustness' && (
             <div className="space-y-6">
               <h2 className="text-lg font-medium text-zinc-900">Sensor Robustness & Degradation Response</h2>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 {characterisation.scenarioSummaries.map(s => (
                   <div key={s.scenarioId} className="bg-white p-5 rounded-xl border border-zinc-200">
                     <h3 className="font-medium text-zinc-900 mb-4">{s.scenarioName}</h3>
                     <div className="space-y-4">
                       <h4 className="text-xs font-semibold text-zinc-500 uppercase">Response Latency (Days)</h4>
                       {s.degradationResponseLatency && s.degradationResponseLatency.map(dr => (
                         <div key={dr.threshold} className="flex justify-between items-center text-sm border-b border-zinc-100 pb-2">
                           <span className="text-zinc-600">Threshold {dr.threshold.toFixed(2)}</span>
                           <div className="text-right">
                             <span className="block text-zinc-900">{dr.averageDelay !== null ? dr.averageDelay.toFixed(1) + 'd delay' : 'N/A'}</span>
                             <span className="block text-xs text-zinc-500">FP: {dr.falsePositiveCount} | Miss: {dr.missedDetectionCount}</span>
                           </div>
                         </div>
                       ))}
                       {(!s.degradationResponseLatency || s.degradationResponseLatency.length === 0) && (
                         <p className="text-sm text-zinc-500">No threshold crossings recorded.</p>
                       )}
                     </div>
                   </div>
                 ))}
               </div>
             </div>
          )}

          {activeTab === 'decisions' && (
             <div className="space-y-6">
               <h2 className="text-lg font-medium text-zinc-900">Decision Stability & Divergence</h2>
               <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 {characterisation.scenarioSummaries.map(s => (
                   <div key={s.scenarioId} className="bg-white p-5 rounded-xl border border-zinc-200">
                     <h3 className="font-medium text-zinc-900 mb-4">{s.scenarioName}</h3>
                     <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-zinc-600">Total Decisions</span>
                          <span className="font-medium">{s.decisionMetrics.totalDecisions}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-600">Agreement</span>
                          <span className="font-medium">{s.decisionMetrics.agreementCount}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-600">Divergence</span>
                          <span className="font-medium">{s.decisionMetrics.divergenceCount}</span>
                        </div>
                        <div className="flex justify-between border-t border-zinc-100 pt-2 mt-2">
                          <span className="text-zinc-600">Unnecessary Flapping</span>
                          <span className="font-medium text-orange-600">{s.decisionMetrics.unnecessaryChangesCount}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-600">Stability Score</span>
                          <span className="font-medium">{(s.decisionMetrics.decisionStabilityScore * 100).toFixed(1)}%</span>
                        </div>
                     </div>
                   </div>
                 ))}
               </div>
             </div>
          )}

          {activeTab === 'failures' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-1 border border-zinc-200 rounded-xl bg-white overflow-hidden max-h-[600px] overflow-y-auto">
                <div className="p-4 border-b border-zinc-200 bg-zinc-50">
                  <h3 className="font-semibold text-zinc-900">Detected Failures</h3>
                </div>
                <div className="divide-y divide-zinc-100">
                  {characterisation.failureCases.map(fc => (
                    <button 
                      key={fc.failureCaseId}
                      onClick={() => setSelectedFailure(fc)}
                      className={`w-full text-left p-4 hover:bg-zinc-50 transition-colors ${selectedFailure?.failureCaseId === fc.failureCaseId ? 'bg-indigo-50' : ''}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-zinc-500">{fc.scenarioId}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${fc.severity === 'High' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                          {fc.severity}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-zinc-900 line-clamp-2">{fc.description}</p>
                    </button>
                  ))}
                  {characterisation.failureCases.length === 0 && (
                    <div className="p-6 text-center text-zinc-500 text-sm">
                      <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                      No significant failure cases detected in this baseline.
                    </div>
                  )}
                </div>
              </div>
              
              <div className="lg:col-span-2">
                {selectedFailure ? (
                  <div className="border border-zinc-200 rounded-xl bg-white p-6">
                    <div className="flex items-start justify-between mb-6">
                      <div>
                        <h2 className="text-xl font-semibold text-zinc-900 mb-1">Failure Case {selectedFailure.failureCaseId}</h2>
                        <p className="text-sm text-zinc-500">Run: {selectedFailure.experimentRunId} | Scenario: {selectedFailure.scenarioId}</p>
                      </div>
                      <span className={`text-xs font-medium px-2 py-1 rounded ${selectedFailure.severity === 'High' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                        {selectedFailure.severity} Severity
                      </span>
                    </div>
                    
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-900 mb-2">Description</h3>
                        <p className="text-sm text-zinc-700 bg-zinc-50 p-4 rounded-lg border border-zinc-100">{selectedFailure.description}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-900 mb-2">Suspected Cause (Hypothesis)</h3>
                        <p className="text-sm text-zinc-700 bg-zinc-50 p-4 rounded-lg border border-zinc-100">{selectedFailure.suspectedCause}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="border border-zinc-200 rounded-lg p-4">
                          <p className="text-xs font-medium text-zinc-500 mb-1">Category</p>
                          <p className="text-sm text-zinc-900">{selectedFailure.category}</p>
                        </div>
                        <div className="border border-zinc-200 rounded-lg p-4">
                          <p className="text-xs font-medium text-zinc-500 mb-1">Simulation Day</p>
                          <p className="text-sm text-zinc-900">{selectedFailure.simulationDay > 0 ? selectedFailure.simulationDay : 'Overall Run'}</p>
                        </div>
                        <div className="border border-zinc-200 rounded-lg p-4 col-span-2">
                          <p className="text-xs font-medium text-zinc-500 mb-1">Model Versions Implicated</p>
                          <div className="flex gap-4 text-sm text-zinc-900">
                            <span>Estimator: {selectedFailure.modelVersions.estimatorVersion}</span>
                            <span>Predictor: {selectedFailure.modelVersions.predictionVersion}</span>
                            <span>Evaluator: {selectedFailure.modelVersions.evaluatorVersion}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full border border-zinc-200 border-dashed rounded-xl flex items-center justify-center text-zinc-500 text-sm p-6 bg-zinc-50/50">
                    Select a failure case from the list to view detailed observations and suspected causes.
                  </div>
                )}
              </div>
            </div>
          )}

        </main>
      )}
    </div>
  );
}
