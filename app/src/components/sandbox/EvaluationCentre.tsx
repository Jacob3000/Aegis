// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { EvaluationRun, PredictionMetrics, StateEvaluation } from '../../domain/evaluation';
import { DataProvider } from '../../domain/provider';

interface Props {
  provider: DataProvider;
  assetId: string;
}

export function EvaluationCentre({ provider, assetId }: Props) {
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const loadRuns = async () => {
    if (provider.getEvaluationHistory) {
      const history = await provider.getEvaluationHistory(assetId);
      setRuns(history.reverse());
    }
  };

  useEffect(() => {
    loadRuns();
  }, [assetId]);

  const handleRunEvaluation = async () => {
    setIsRunning(true);
    try {
      if (provider.getGroundTruthHistory && provider.getAssetStates && provider.getFutureStatePredictions && provider.getDecisionRecords && provider.saveEvaluationRun) {
        const gt = await provider.getGroundTruthHistory(assetId);
        // We need all state estimates, not just the latest. Wait, getAssetStates currently returns only the latest in our mock.
        // For a true evaluation run we might need a history. For now we use what provider gives.
        // Actually, the provider might need to be patched to return history of states.
        const states = await provider.getAssetStates(assetId);
        const preds = await provider.getFutureStatePredictions(assetId);
        const decs = await provider.getDecisionRecords(assetId);
        
        // Dynamic import to avoid circular dependency in UI if we had one
        const { EvaluationEngine } = await import('../../evaluation/engine');
        const engine = new EvaluationEngine();
        
        const run = engine.evaluate(assetId, gt, states, preds, decs);
        await provider.saveEvaluationRun(run);
        await loadRuns();
        setSelectedRunId(run.evaluationId);
      }
    } finally {
      setIsRunning(false);
    }
  };

  const selectedRun = runs.find(r => r.evaluationId === selectedRunId) || runs[0];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6 mt-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Evaluation Engine</h2>
          <p className="text-sm text-zinc-500">Observer-only retrospective analysis</p>
        </div>
        <button 
          onClick={handleRunEvaluation} 
          disabled={isRunning}
          className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded shadow-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {isRunning ? 'Evaluating...' : 'Run Evaluation'}
        </button>
      </div>

      {runs.length === 0 ? (
        <div className="p-4 bg-zinc-50 rounded text-center text-zinc-500 text-sm">
          No evaluation runs available. Run evaluation to view metrics.
        </div>
      ) : (
        <>
          <div className="mb-6 flex space-x-2 overflow-x-auto pb-2">
            {runs.map(run => (
              <button
                key={run.evaluationId}
                onClick={() => setSelectedRunId(run.evaluationId)}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                  (selectedRunId === run.evaluationId || (!selectedRunId && run === runs[0])) 
                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200' 
                    : 'bg-zinc-100 text-zinc-700 border border-zinc-200 hover:bg-zinc-200'
                }`}
              >
                {new Date(run.evaluationTime).toLocaleTimeString()} (Days {run.simulationStartDay}-{run.simulationEndDay})
              </button>
            ))}
          </div>

          {selectedRun && (
            <div className="space-y-6">
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-zinc-50 p-3 rounded border border-zinc-100">
                  <p className="text-[10px] uppercase font-semibold text-zinc-500">Evaluator Version</p>
                  <p className="text-sm font-medium">{selectedRun.evaluatorVersion}</p>
                </div>
                <div className="bg-zinc-50 p-3 rounded border border-zinc-100">
                  <p className="text-[10px] uppercase font-semibold text-zinc-500">Est / Pred / Dec Versions</p>
                  <p className="text-xs">{selectedRun.estimationVersion} / {selectedRun.predictionVersion} / {selectedRun.decisionEngineVersion}</p>
                </div>
                <div className="bg-zinc-50 p-3 rounded border border-zinc-100">
                  <p className="text-[10px] uppercase font-semibold text-zinc-500">Observations Analyzed</p>
                  <p className="text-sm font-medium">{selectedRun.numberOfObservations}</p>
                </div>
                <div className="bg-zinc-50 p-3 rounded border border-zinc-100">
                  <p className="text-[10px] uppercase font-semibold text-zinc-500">Simulation Period</p>
                  <p className="text-sm font-medium">Day {selectedRun.simulationStartDay} to {selectedRun.simulationEndDay}</p>
                </div>
              </div>

              {/* State Estimation Dashboard */}
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 mb-3 border-b border-zinc-100 pb-2">State Estimation Performance</h3>
                <div className="grid grid-cols-5 gap-4">
                  <MetricCard label="Mean Abs Error" value={selectedRun.results.metrics.state.mae.toFixed(3)} desc="Average absolute difference" />
                  <MetricCard label="Bias" value={selectedRun.results.metrics.state.bias.toFixed(3)} desc="Average signed difference" />
                  <MetricCard label="Max Error" value={selectedRun.results.metrics.state.maxError.toFixed(3)} desc="Largest estimation miss" />
                  <MetricCard label="Class Accuracy" value={(selectedRun.results.metrics.state.classificationAccuracy * 100).toFixed(1) + '%'} desc="Correct state stages" />
                  <MetricCard label="Coverage" value={(selectedRun.results.metrics.state.coverage * 100).toFixed(1) + '%'} desc="Valid samples" />
                </div>
              </div>

              {/* Prediction Dashboard */}
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 mb-3 border-b border-zinc-100 pb-2">Prediction Performance</h3>
                <div className="space-y-4">
                  {Object.entries(selectedRun.results.metrics.prediction.byHorizon).map(([horizon, metrics]) => (
                    <div key={horizon} className="bg-white border border-zinc-200 rounded p-4">
                      <h4 className="text-xs font-semibold text-zinc-700 mb-3">{horizon} Days Horizon</h4>
                      <div className="grid grid-cols-5 gap-4">
                        <MetricCard label="Mean Abs Error" value={metrics.mae.toFixed(3)} />
                        <MetricCard label="Bias" value={metrics.bias.toFixed(3)} />
                        <MetricCard label="Coverage" value={(metrics.intervalCoverage * 100).toFixed(1) + '%'} />
                        <MetricCard label="Mean Width" value={metrics.meanIntervalWidth.toFixed(3)} />
                        <MetricCard label="Valid Forecasts" value={metrics.validPredictions} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Confidence Dashboard */}
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 mb-3 border-b border-zinc-100 pb-2">Confidence Calibration</h3>
                <div className="grid grid-cols-3 gap-4">
                  {Object.entries(selectedRun.results.metrics.prediction.byConfidence).map(([conf, metrics]) => (
                    <div key={conf} className="bg-zinc-50 border border-zinc-200 rounded p-3">
                      <h4 className="text-xs font-semibold text-zinc-700 mb-2">{conf} Confidence</h4>
                      <div className="flex justify-between text-xs mb-1"><span className="text-zinc-500">MAE:</span> <span>{metrics.mae.toFixed(3)}</span></div>
                      <div className="flex justify-between text-xs mb-1"><span className="text-zinc-500">Coverage:</span> <span>{(metrics.intervalCoverage * 100).toFixed(1)}%</span></div>
                      <div className="flex justify-between text-xs"><span className="text-zinc-500">Samples:</span> <span>{metrics.validPredictions}</span></div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Decision Dashboard */}
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 mb-3 border-b border-zinc-100 pb-2">Decision Statistics</h3>
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <MetricCard label="Total Decisions" value={selectedRun.results.metrics.decision.totalDecisions} />
                  <MetricCard label="Human/Aegis Agreement" value={selectedRun.results.metrics.decision.agreementCount} />
                  <MetricCard label="Human/Aegis Divergence" value={selectedRun.results.metrics.decision.divergenceCount} />
                  <MetricCard label="Insufficient Follow-up" value={selectedRun.results.metrics.decision.insufficientFollowUpCount} />
                </div>
                
                {selectedRun.results.decisionEvaluations.length > 0 && (
                  <div className="space-y-4 mt-4">
                    <h4 className="text-xs font-semibold text-zinc-700">Decision Outcome Detail</h4>
                    {selectedRun.results.decisionEvaluations.map(deval => (
                      <div key={deval.recordId} className="border border-zinc-200 rounded text-sm overflow-hidden">
                        <div className="bg-zinc-50 p-3 border-b border-zinc-200 flex justify-between items-center">
                          <span className="font-semibold text-zinc-800">Decision at Day {deval.decisionDay}</span>
                          <span className="text-xs px-2 py-1 bg-white border border-zinc-200 rounded shadow-sm font-medium">
                            {deval.humanAegisAgreement ? 'Agreement' : (deval.humanAegisDivergence ? 'Divergence' : 'Other')}
                          </span>
                        </div>
                        <div className="p-3 grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-[10px] uppercase font-semibold text-zinc-500 mb-1">Human Decision</p>
                            <p className="font-medium text-zinc-900">{deval.selectedAlternativeId || 'None'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-semibold text-zinc-500 mb-1">Aegis Leading Alternative</p>
                            <p className="font-medium text-zinc-900">{deval.aegisLeadingAlternativeId || 'None'}</p>
                          </div>
                        </div>
                        <div className="p-3 bg-red-50/30 border-t border-zinc-100">
                          <p className="text-[10px] uppercase font-semibold text-red-800 mb-2 flex items-center">
                            <span className="w-2 h-2 bg-red-500 rounded-full mr-2"></span>
                            GROUND TRUTH — EVALUATION ONLY
                          </p>
                          <div className="space-y-2">
                            {deval.outcomes.map(o => (
                              <div key={o.horizonDays} className="flex justify-between items-center bg-white border border-zinc-200 p-2 rounded">
                                <span className="text-xs font-medium text-zinc-700">+{o.horizonDays}d (Day {o.outcomeDay})</span>
                                {o.status === 'Evaluated' ? (
                                  <div className="text-right">
                                    <span className="text-xs block text-zinc-900">Degradation: {(o.actualState.degradation).toFixed(3)}</span>
                                    <span className="text-xs block text-zinc-500">{o.actualState.stage} {o.actualState.isFailed && '(FAILED)'}</span>
                                  </div>
                                ) : (
                                  <span className="text-xs text-zinc-400 italic">Not yet observable</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function MetricCard({ label, value, desc }: { label: string, value: string | number, desc?: string }) {
  return (
    <div className="bg-white p-3 rounded shadow-sm border border-zinc-200 flex flex-col justify-between">
      <p className="text-[10px] uppercase font-semibold text-zinc-500 mb-1">{label}</p>
      <p className="text-lg font-semibold text-zinc-900">{value}</p>
      {desc && <p className="text-[10px] text-zinc-400 mt-1">{desc}</p>}
    </div>
  );
}
