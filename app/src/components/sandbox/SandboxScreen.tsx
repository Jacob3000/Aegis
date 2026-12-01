// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { useDataContext } from '../../contexts/DataContext';
import { Play, Pause, StepForward, RotateCcw } from 'lucide-react';
import { RechartsLineChart } from './RechartsLineChart';
import { EstimatedAssetState, FutureStatePrediction } from '../../domain/models';
import { DecisionSituation, HumanDecision, DecisionRecord } from '../../domain/decision';
import { InterventionType } from '../../domain/intervention';
import { OutcomeAnalysisView } from './OutcomeAnalysisView';
import { ComparativeAnalysisView } from './ComparativeAnalysisView';
import { ResearchMultiSeedView } from './ResearchMultiSeedView';
import { ResearchAdaptiveView } from './ResearchAdaptiveView';
import { ResearchEpistemicView } from './ResearchEpistemicView';
import { DecisionCentre } from './DecisionCentre';

export function SandboxScreen() {
  const { mode, setMode, simulationEngine, provider } = useDataContext();
  const [trigger, setTrigger] = useState(0);
  const [estimatedState, setEstimatedState] = useState<EstimatedAssetState | null>(null);
  const [predictionHistory, setPredictionHistory] = useState<any[]>([]);

  const [decisionSituation, setDecisionSituation] = useState<DecisionSituation | null>(null);
  const [decisionRecords, setDecisionRecords] = useState<DecisionRecord[]>([]);
  const [outcomeRecords, setOutcomeRecords] = useState<any[]>([]);

  // Function to refresh decision records
  const loadDecisionRecords = async () => {
    if (provider && provider.getDecisionRecords) {
      const records = await provider.getDecisionRecords('ast-sim-001');
      if ((provider as any).getOutcomeRecords) {
        const outs = await (provider as any).getOutcomeRecords('ast-sim-001');
        setOutcomeRecords(outs);
      }
      setDecisionRecords(records);
    }
  };

  useEffect(() => {
    loadDecisionRecords();
  }, [provider]);

  // Hook into the decision engine to update state
  useEffect(() => {
     if (provider && provider.getDecisionSituation) {
         provider.getDecisionSituation('ast-sim-001').then(ds => {
             if (ds) setDecisionSituation(ds);
         }).catch(console.error);
     }
  }, [simulationEngine?.getState().day, provider]);

  const handleDecision = async (humanDecision: HumanDecision, snapshot: DecisionSituation) => {
    if (!snapshot || !provider || !provider.saveDecisionRecord) return;
    
    const record: DecisionRecord = {
      recordId: 'rec-' + Date.now(),
      timestamp: new Date().toISOString(),
      simulationDay: snapshot.simulationDay,
      situationSnapshot: snapshot,
      humanDecision: humanDecision,
      informationRequests: []
    };
    
    await provider.saveDecisionRecord(record);
    
    // If it's an info request, save that too
    if (humanDecision.decisionStatus === 'Information Requested' && provider.saveInformationRequest) {
      await provider.saveInformationRequest({
         requestId: 'req-' + Date.now(),
         decisionId: humanDecision.decisionId,
         requestedInformation: 'General Info Request', // Placeholder
         reason: humanDecision.reason,
         requestedBy: humanDecision.decisionMaker,
         createdAt: new Date().toISOString(),
         simulationDay: snapshot.simulationDay,
         status: 'Requested'
      });
    }

    if (humanDecision.decisionStatus === 'Decided' && provider.saveIntervention && humanDecision.selectedAlternativeId) {
      const selectedAlt = snapshot.availableAlternatives.find(a => a.id === humanDecision.selectedAlternativeId);
      if (selectedAlt) {
        let type: InterventionType = 'Monitor';
        if (selectedAlt.actionType === 'Information Gathering') type = 'Information Gathering';
        if (selectedAlt.actionType === 'Physical Intervention') type = 'Physical Intervention';

        await provider.saveIntervention({
          interventionId: 'int-' + Date.now(),
          decisionId: record.recordId,
          simulationDay: snapshot.simulationDay,
          interventionType: type,
          targetAssetId: snapshot.assetId,
          requestedAt: new Date().toISOString(),
          status: 'Pending',
          sourceAlternativeId: selectedAlt.id
        });
      }
    }

    await loadDecisionRecords();
  };
  

  // Poll for updates if playing
  useEffect(() => {
    let timer: any;
    if (simulationEngine && !simulationEngine.getState().isPaused) {
      timer = setInterval(() => {
        simulationEngine.step();
        setTrigger(t => t + 1);
      }, 1000); // 1 step per second for now
    }
    return () => clearInterval(timer);
  }, [simulationEngine, simulationEngine?.getState().isPaused]);

  useEffect(() => {
    if (provider) {
      provider.getLatestAssetState('ast-sim-001').then(res => {
        setEstimatedState(res as EstimatedAssetState);
      });
      if (provider.getFutureStatePredictions) {
        provider.getFutureStatePredictions('ast-sim-001').then(res => {
          setPredictionHistory(res);
        });
      }
      if ((provider as any).getDecisionSituation) {
        (provider as any).getDecisionSituation('ast-sim-001').then((res: any) => {
          setDecisionSituation(res);
        });
      }
    }
  }, [trigger, provider]);

  if (!simulationEngine) return <div>No Engine</div>;

  const state = simulationEngine.getState();
  const gt = state.groundTruth[simulationEngine?.getState().day - 1] || null;
  const obs = state.observations[simulationEngine?.getState().day - 1] || [];

  const handlePlayPause = () => {
    state.isPaused = !state.isPaused;
    setTrigger(t => t + 1);
  };

  const handleStep = () => {
    simulationEngine.step();
    setTrigger(t => t + 1);
  };

  const handleReset = () => {
    simulationEngine.reset();
    setTrigger(t => t + 1);
  };

  const handleModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setMode(e.target.value as any);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-50 flex flex-col font-sans">
      <div className="p-6 pb-0 max-w-6xl mx-auto w-full">
        <header className="mb-6 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 tracking-tight">Aegis Sandbox</h1>
            <p className="text-zinc-500 mt-1">SIMULATION / RESEARCH</p>
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-sm">
              <label className="mr-2 text-zinc-500">Data Source:</label>
              <select value={mode} onChange={handleModeChange} className="border border-zinc-300 rounded px-2 py-1 bg-white shadow-sm focus:outline-none focus:ring-1 focus:ring-zinc-900">
                <option value="demo">Demo Data</option>
                <option value="simulation">Simulation</option>
              </select>
            </div>
            
            <div className="bg-white border border-zinc-200 rounded-lg p-1 flex items-center shadow-sm space-x-1">
              <button onClick={handlePlayPause} className="p-2 hover:bg-zinc-100 rounded text-zinc-700">
                {state.isPaused ? <Play size={18} /> : <Pause size={18} />}
              </button>
              <button onClick={handleStep} disabled={!state.isPaused} className="p-2 hover:bg-zinc-100 rounded text-zinc-700 disabled:opacity-50">
                <StepForward size={18} />
              </button>
              <button onClick={handleReset} className="p-2 hover:bg-zinc-100 rounded text-zinc-700">
                <RotateCcw size={18} />
              </button>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-3 gap-6 mb-6">
          <div className="col-span-1 bg-white border border-zinc-200 rounded-xl p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-zinc-900 mb-4">Simulation Status</h2>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-500">Day</span>
                <span className="font-mono text-zinc-900">{simulationEngine?.getState().day}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Operating Regime</span>
                <span className="font-mono text-zinc-900">{gt?.regime || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Scenario</span>
                <span className="font-mono text-zinc-900">{state.config.scenarioId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Run ID</span>
                <span className="font-mono text-zinc-900">{state.config.runId}</span>
              </div>
              
              {state.activeInterventions && state.activeInterventions.filter((i: any) => i.status === 'Applied').length > 0 && (
                <div className="pt-3 border-t border-zinc-100">
                  <span className="text-zinc-500 text-xs uppercase tracking-wider block mb-2">Active Interventions</span>
                  {state.activeInterventions.filter((i: any) => i.status === 'Applied').map((i: any) => (
                    <div key={i.interventionId} className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-amber-600">{i.type}</span>
                      <span className="text-zinc-500">Ends Day {i.endDay}</span>
                    </div>
                  ))}
                </div>
              )}

              {state.events && state.events.length > 0 && (
                <div className="pt-3 border-t border-zinc-100 max-h-24 overflow-y-auto">
                  <span className="text-zinc-500 text-xs uppercase tracking-wider block mb-2">Recent Events</span>
                  {[...state.events].reverse().slice(0, 3).map((e: any, idx: number) => (
                    <div key={idx} className="text-xs text-zinc-600 mb-1 leading-tight">
                      <span className="font-mono text-zinc-400 mr-1">D{e.day}</span>
                      {e.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          
          <div className="col-span-2 bg-white border border-zinc-200 rounded-xl p-5 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-red-50 text-red-600 text-xs font-bold px-3 py-1 rounded-bl-lg border-b border-l border-red-100">
              RESEARCH ONLY
            </div>
            <h2 className="text-sm font-semibold text-zinc-900 mb-4">Ground Truth</h2>
            <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-500">True Degradation</span>
                <span className="font-mono text-zinc-900">{(gt?.degradation || 0).toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">True Stage</span>
                <span className="font-mono text-zinc-900">{gt?.stage || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Failure State</span>
                <span className={`font-mono ${gt?.isFailed ? 'text-red-600' : 'text-zinc-900'}`}>{gt?.isFailed ? 'Failed' : 'Operational'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Actual Load</span>
                <span className="font-mono text-zinc-900">{(gt?.load || 0).toFixed(1)} %</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Actual Temp</span>
                <span className="font-mono text-zinc-900">{(gt?.temperature || 0).toFixed(1)} °C</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Actual Stress</span>
                <span className="font-mono text-zinc-900">{(gt?.stress || 0).toFixed(1)} MPa</span>
              </div>
            </div>
          </div>
        </div>

        
        <div className="grid grid-cols-2 gap-6 mb-6">
          <div className="bg-white border border-blue-200 rounded-xl p-5 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-blue-50 text-blue-600 text-xs font-bold px-3 py-1 rounded-bl-lg border-b border-l border-blue-100">
              AEGIS ESTIMATE (NOT GROUND TRUTH)
            </div>
            <h2 className="text-sm font-semibold text-zinc-900 mb-4">Aegis Current Belief</h2>
            {estimatedState ? (
              <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Condition</span>
                  <span className="font-mono text-zinc-900">{estimatedState.condition}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Est. Degradation</span>
                  <span className="font-mono text-zinc-900">
                    {estimatedState.estimatedDegradation === 'Unknown' ? 'Unknown' : Number(estimatedState.estimatedDegradation).toFixed(4)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Confidence</span>
                  <span className="font-mono text-zinc-900">{estimatedState.confidenceLevel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Evidence Agreement</span>
                  <span className="font-mono text-zinc-900">{estimatedState.evidenceAgreement}</span>
                </div>
                <div className="flex justify-between col-span-2 mt-2">
                  <span className="text-zinc-500 w-1/3">Primary Signals:</span>
                  <span className="font-mono text-zinc-900 text-right w-2/3 truncate">
                    {estimatedState.trends?.primarySignals?.length ? estimatedState.trends.primarySignals.join(', ') : 'None'}
                  </span>
                </div>
                <div className="flex justify-between col-span-2">
                  <span className="text-zinc-500 w-1/3">Information Gaps:</span>
                  <span className="font-mono text-zinc-900 text-right w-2/3 truncate">
                    {estimatedState?.informationGaps?.length ? estimatedState.informationGaps.join(', ') : 'None'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-sm text-zinc-500">Waiting for evidence...</div>
            )}
          </div>
          
          
          <div className="bg-white border border-purple-200 rounded-xl p-5 shadow-sm relative overflow-hidden flex flex-col">
            <div className="absolute top-0 right-0 bg-purple-50 text-purple-600 text-xs font-bold px-3 py-1 rounded-bl-lg border-b border-l border-purple-100">
              AEGIS PREDICTION
            </div>
            <h2 className="text-sm font-semibold text-zinc-900 mb-4">Aegis Forecast</h2>
            {predictionHistory.length > 0 ? (
              <div className="flex-1 overflow-y-auto">
                <div className="flex flex-col space-y-4 text-sm">
                  <div className="flex space-x-2">
                    {predictionHistory[0].horizons.map(h => (
                      <div key={h.horizonDays} className="flex-1 bg-zinc-50 border border-zinc-200 rounded p-2 text-center">
                        <div className="text-xs text-zinc-500 font-semibold mb-1">{h.horizonDays} Days</div>
                        <div className="font-mono text-zinc-900 text-sm">
                           {h.range ? `${h.range.lowerBound.toFixed(2)} - ${h.range.upperBound.toFixed(2)}` : 'N/A'}
                        </div>
                        <div className="text-xs text-zinc-500 mt-1">{h.predictedCondition}</div>
                      </div>
                    ))}
                  </div>
                  <div>
                     <div className="text-xs font-semibold text-zinc-500 mb-1">UNCERTAINTY DRIVERS</div>
                     <ul className="list-disc pl-4 text-zinc-700 text-xs space-y-1">
                       {predictionHistory[0].horizons[0]?.uncertaintyDrivers?.map((d, i) => <li key={i}>{d}</li>)}
                     </ul>
                  </div>
                  <div>
                     <div className="text-xs font-semibold text-zinc-500 mb-1">ASSUMPTIONS</div>
                     <ul className="list-disc pl-4 text-zinc-700 text-xs space-y-1">
                       {predictionHistory[0].horizons[0]?.assumptions?.map((a, i) => <li key={i}>{a}</li>)}
                     </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-sm text-zinc-500">Waiting for forecast...</div>
            )}
          </div>

        </div>

        <h2 className="text-sm font-semibold text-zinc-900 mb-3">Simulated Sensors (Visible to Aegis)</h2>
        <div className="grid grid-cols-3 gap-4 mb-6">
          {obs.map(o => (
            <div key={o.type} className={`bg-white border rounded-xl p-4 shadow-sm ${o.availability === 'Unavailable' ? 'border-amber-200 bg-amber-50' : 'border-zinc-200'}`}>
              <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">{o.type}</div>
              <div className="flex items-baseline space-x-1">
                <span className="text-2xl font-semibold text-zinc-900">{o.value !== null ? o.value.toFixed(2) : '---'}</span>
                {o.value !== null && <span className="text-sm text-zinc-500">{o.unit}</span>}
              </div>
              <div className="mt-3 flex justify-between text-xs text-zinc-400">
                <span>{o.availability}</span>
                <span>{o.quality} Q</span>
              </div>
            </div>
          ))}
        </div>

        
        <h2 className="text-sm font-semibold text-zinc-900 mb-3">Forecast Timeline & History</h2>
        <div className="grid grid-cols-2 gap-6 mb-6">
           <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm h-64 flex flex-col">
              <h2 className="text-sm font-semibold text-zinc-900 mb-4">Prediction History (Research Only)</h2>
              <div className="flex-1 overflow-y-auto space-y-2">
                {predictionHistory.map((p, i) => (
                  <div key={i} className="text-xs flex flex-col pb-2 border-b border-zinc-100 mb-2">
                    <div className="flex justify-between font-mono mb-1">
                      <span className="text-purple-600 font-semibold">{p.forecastOrigin}</span>
                      <span className="text-zinc-500">{p.predictionVersion}</span>
                    </div>
                    <div className="text-zinc-700">
                      14d: {p.horizons.find(h=>h.horizonDays===14)?.predictedCondition} ({p.horizons.find(h=>h.horizonDays===14)?.confidence})
                    </div>
                  </div>
                ))}
              </div>
           </div>
           
           <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm h-64 flex flex-col">
              <h2 className="text-sm font-semibold text-zinc-900 mb-4">Forecast Timeline (14-Day Trajectory)</h2>
              <div className="flex-1 flex items-center justify-center text-zinc-400 text-sm">
                {/* To implement: visual timeline plotting central estimate and range */}
                {predictionHistory.length > 0 ? (
                  <div className="w-full flex justify-between items-end h-full pt-4 pb-2">
                    <div className="flex flex-col items-center">
                       <div className="h-24 w-4 bg-blue-200 rounded-t relative">
                         <div className="absolute bottom-0 w-full bg-blue-500 rounded-t" style={{height: `${(estimatedState?.estimatedDegradation as number || 0)*100}%`}}></div>
                       </div>
                       <span className="text-xs mt-2 font-mono">Current</span>
                    </div>
                    {predictionHistory[0].horizons.map(h => (
                      <div key={h.horizonDays} className="flex flex-col items-center">
                         <div className="h-24 w-4 bg-purple-200 rounded-t relative">
                           {h.range && (
                             <div className="absolute w-full bg-purple-400/50" style={{bottom: `${h.range.lowerBound*100}%`, height: `${(h.range.upperBound - h.range.lowerBound)*100}%`}}></div>
                           )}
                           <div className="absolute w-full h-1 bg-purple-600" style={{bottom: `${(h.centralEstimate as number)*100}%`}}></div>
                         </div>
                         <span className="text-xs mt-2 font-mono">{h.horizonDays}d</span>
                      </div>
                    ))}
                  </div>
                ) : 'Waiting for prediction data...'}
              </div>
           </div>
        </div>

        
        <DecisionCentre 
           decisionSituation={decisionSituation} 
           history={decisionRecords}
           onDecision={handleDecision}
        />
        <div className="grid grid-cols-2 gap-6 mb-6">
           <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm h-64 flex flex-col">
              <h2 className="text-sm font-semibold text-zinc-900 mb-4">Event Log</h2>

              <div className="flex-1 overflow-y-auto space-y-2">
                {state.events?.slice().reverse().map((e, i) => (
                  <div key={i} className="text-sm flex items-start space-x-3">
                    <span className="text-zinc-400 shrink-0 font-mono w-14">Day {e.day}</span>
                    <span className={`${e.type === 'error' ? 'text-red-600' : e.type === 'warning' ? 'text-amber-600' : 'text-zinc-700'}`}>{e.message}</span>
                  </div>
                ))}
              </div>
           </div>
           
           <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm h-64 flex flex-col">
              <h2 className="text-sm font-semibold text-zinc-900 mb-4">Historical Sensor View (Vibration)</h2>
              <div className="flex-1">
                 <RechartsLineChart data={state.observations} dataKey="Vibration" />
              </div>
           </div>
        </div>
        <OutcomeAnalysisView outcomes={outcomeRecords} />
        <ComparativeAnalysisView currentConfig={state.config} />
        <ResearchMultiSeedView currentConfig={state.config} />
        <ResearchAdaptiveView currentConfig={state.config} />
        <ResearchEpistemicView currentConfig={state.config} />
      </div>
    </div>
  );
}
