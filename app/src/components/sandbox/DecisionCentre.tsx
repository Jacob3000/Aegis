import React, { useState, useEffect } from 'react';
import { DecisionSituation, HumanDecision, DecisionRecord } from '../../domain/decision';

interface Props {
  decisionSituation: DecisionSituation | null;
  history: DecisionRecord[];
  onDecision: (decision: HumanDecision, snapshot: DecisionSituation) => void;
}

export function DecisionCentre({ decisionSituation, history, onDecision }: Props) {
  const [selectedAltId, setSelectedAltId] = useState<string | null>(null);
  const [rationale, setRationale] = useState('');
  const [status, setStatus] = useState<'Open' | 'Review'>('Open');
  const [actionType, setActionType] = useState<'Select' | 'Defer' | 'Info'>('Select');
  const [activeDecisionContext, setActiveDecisionContext] = useState<DecisionSituation | null>(null);

  if (!decisionSituation) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6 mb-8 mt-8">
        <h2 className="text-sm font-semibold text-zinc-900 mb-2">AEGIS DECISION CENTRE</h2>
        <p className="text-sm text-zinc-500">Waiting for sufficient data to generate decision analysis...</p>
      </div>
    );
  }

  const handleAction = (type: 'Select' | 'Defer' | 'Info', altId?: string) => {
    setActionType(type);
    if (altId) setSelectedAltId(altId);
    setStatus('Review');
    setRationale('');
    setActiveDecisionContext(JSON.parse(JSON.stringify(decisionSituation)));
  };

  const handleConfirm = () => {
    if (!activeDecisionContext) return;
    const isSelect = actionType === 'Select';
    const differed = isSelect && selectedAltId !== activeDecisionContext.leadingAlternativeId;
    
    let finalStatus: any = 'Decided';
    if (actionType === 'Defer') finalStatus = 'Deferred';
    if (actionType === 'Info') finalStatus = 'Information Requested';

    const decision: HumanDecision = {
      decisionId: activeDecisionContext.decisionId,
      selectedAlternativeId: isSelect ? (selectedAltId || undefined) : undefined,
      decisionMaker: 'Sandbox Operator', // Simulated auth
      decisionTime: new Date().toISOString(),
      reason: rationale,
      differedFromAegis: isSelect ? differed : false,
      decisionStatus: finalStatus,
      selectedAtSimulationDay: activeDecisionContext.simulationDay
    };
    onDecision(decision, activeDecisionContext);
    setStatus('Open');
    setSelectedAltId(null);
    setRationale('');
    setActiveDecisionContext(null);
  };
  
  const handleReviewUpdated = () => {
      setActiveDecisionContext(JSON.parse(JSON.stringify(decisionSituation)));
  };

  const isNewInfoAvailable = status === 'Review' && activeDecisionContext && decisionSituation.simulationDay !== activeDecisionContext.simulationDay;

  // Use the active context when in review mode, otherwise use the live situation
  const currentContext = status === 'Review' && activeDecisionContext ? activeDecisionContext : decisionSituation;

  const leadingAlt = currentContext.availableAlternatives.find(a => a.id === currentContext.leadingAlternativeId);
  const selectedAlt = currentContext.availableAlternatives.find(a => a.id === selectedAltId);

  return (
    <div className="mt-8">
      {status === 'Review' ? (
        <div className="bg-white rounded-xl shadow-sm border border-blue-200 p-6 mb-8">
          <h2 className="text-sm font-semibold text-zinc-900 mb-4 flex justify-between items-center">
            <span>REVIEW DECISION</span>
            <span className="px-2 py-1 bg-zinc-100 text-zinc-600 rounded text-xs font-mono">Captured at Day {activeDecisionContext?.simulationDay}</span>
          </h2>
          
          {isNewInfoAvailable && (
             <div className="bg-amber-50 border border-amber-200 rounded p-4 mb-4 text-sm">
                <div className="flex items-start">
                   <div className="flex-1">
                      <h4 className="font-semibold text-amber-800">New information is available</h4>
                      <p className="text-amber-700 mt-1">The current decision context was captured at Day {activeDecisionContext?.simulationDay}. The simulation has advanced to Day {decisionSituation.simulationDay}.</p>
                   </div>
                </div>
                <div className="mt-3 flex space-x-3">
                   <button onClick={handleReviewUpdated} className="bg-white border border-amber-300 text-amber-700 px-3 py-1.5 rounded text-xs font-semibold hover:bg-amber-100">Review Updated Analysis</button>
                   <button className="bg-amber-600 text-white px-3 py-1.5 rounded text-xs font-semibold" disabled>Continue With Day {activeDecisionContext?.simulationDay} Context</button>
                </div>
             </div>
          )}

          <div className="bg-zinc-50 p-4 rounded border border-zinc-200 mb-4 text-sm">
            {actionType === 'Select' && selectedAlt && (
              <>
                <p className="mb-2"><span className="font-semibold text-zinc-700">Selected Option:</span> {selectedAlt.name}</p>
                <p className="mb-2"><span className="font-semibold text-zinc-700">Aegis Leading Alternative:</span> {leadingAlt?.name}</p>
                {selectedAlt.id !== currentContext.leadingAlternativeId ? (
                   <p className="text-amber-700 font-medium bg-amber-50 inline-block px-2 py-1 rounded">Human decision differs from Aegis's leading alternative.</p>
                ) : (
                   <p className="text-green-700 font-medium bg-green-50 inline-block px-2 py-1 rounded">Selected option matches Aegis's leading alternative.</p>
                )}
              </>
            )}
            {actionType === 'Defer' && <p className="font-semibold text-zinc-700">Action: Defer Decision</p>}
            {actionType === 'Info' && <p className="font-semibold text-zinc-700">Action: Request More Information</p>}
          </div>

          <div className="mb-4">
            <label className="block text-sm font-semibold text-zinc-900 mb-2">Rationale / Reason</label>
            <textarea 
              className="w-full border border-zinc-300 rounded p-3 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
              rows={4}
              placeholder="Explain the reasoning behind this decision..."
              value={rationale}
              onChange={e => setRationale(e.target.value)}
            />
          </div>

          <div className="flex space-x-3">
            <button 
              className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded shadow-sm hover:bg-blue-700 disabled:opacity-50"
              onClick={handleConfirm}
              disabled={!rationale.trim()}
            >
              Confirm Decision
            </button>
            <button 
              className="px-4 py-2 bg-white text-zinc-700 border border-zinc-300 text-sm font-medium rounded shadow-sm hover:bg-zinc-50"
              onClick={() => {
                 setStatus('Open');
                 setActiveDecisionContext(null);
              }}
            >
              Back
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6 mb-8">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-zinc-100">
             <div>
                <h2 className="text-sm font-semibold text-zinc-900 flex items-center">
                  AEGIS DECISION CENTRE
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-medium tracking-wide">
                    {currentContext.decisionEngineVersion}
                  </span>
                </h2>
                <p className="text-xs text-zinc-500 mt-1">Decision Analysis & Human Interaction</p>
             </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
             <div className="bg-zinc-50 p-4 rounded border border-zinc-100">
                <h3 className="text-xs font-semibold text-zinc-900 mb-2">CURRENT SITUATION</h3>
                <div className="text-sm text-zinc-700">
                  <p><span className="font-medium text-zinc-500">Urgency:</span> {currentContext.urgency}</p>
                  <p><span className="font-medium text-zinc-500">Mission:</span> {currentContext.mission.name}</p>
                  <p><span className="font-medium text-zinc-500">Information Gaps:</span> {currentContext.informationGaps.length}</p>
                  <p><span className="font-medium text-zinc-500">Time Available:</span> {currentContext.timeAvailableDays} days</p>
                </div>
             </div>
             <div className="bg-zinc-50 p-4 rounded border border-zinc-100">
                <h3 className="text-xs font-semibold text-zinc-900 mb-2">AEGIS LEADING ALTERNATIVE</h3>
                {leadingAlt ? (() => {
                    const res = currentContext.analysisResults.find(r => r.alternativeId === currentContext.leadingAlternativeId);
                    return res ? (
                      <div>
                        <p className="font-semibold text-green-700">{leadingAlt.name}</p>
                        <p className="text-xs text-zinc-500 mt-1">{leadingAlt.description}</p>
                        <div className="mt-3 space-y-1">
                           <p className="text-xs font-medium text-zinc-700">Why this is leading:</p>
                           {res.advantages.map((adv, idx) => <p key={idx} className="text-[11px] text-zinc-600">• {adv}</p>)}
                        </div>
                      </div>
                    ) : null;
                })() : <p className="text-sm text-zinc-500">No feasible alternative found.</p>}
             </div>
          </div>

          <h3 className="text-xs font-semibold text-zinc-900 mb-4">AVAILABLE OPTIONS</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
             {currentContext.analysisResults.map(res => {
                const alt = currentContext.availableAlternatives.find(a => a.id === res.alternativeId);
                if (!alt) return null;
                const isLeading = res.alternativeId === currentContext.leadingAlternativeId;
                
                return (
                  <div key={res.alternativeId} className={`p-4 rounded-lg border ${isLeading ? 'border-green-300 bg-green-50' : 'border-zinc-200 bg-white'} shadow-sm flex flex-col`}>
                    <div className="flex justify-between items-start mb-2">
                       <h4 className="font-semibold text-sm text-zinc-900">{alt.name}</h4>
                       {isLeading && <span className="bg-green-100 text-green-800 text-[10px] px-2 py-0.5 rounded font-medium">Leading option</span>}
                    </div>
                    <p className="text-xs text-zinc-500 mb-4 flex-grow">{alt.description}</p>
                    
                    {!res.isFeasible ? (
                       <div className="p-2 bg-red-50 text-red-700 text-xs rounded border border-red-100">
                         <strong>Infeasible:</strong> {res.infeasibilityReason}
                       </div>
                    ) : (
                       <>
                         <div className="space-y-2 mb-4">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-zinc-500">Cost:</span>
                              <span className="text-zinc-800">{alt.estimatedCost}</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-zinc-500">Downtime:</span>
                              <span className="text-zinc-800">{alt.estimatedDowntime}h</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-zinc-500">Safety Impact:</span>
                              <span className="text-zinc-800">{alt.safetyImpact}</span>
                            </div>
                         </div>
                         <button 
                            onClick={() => handleAction('Select', alt.id)}
                            className={`w-full py-2 text-xs font-medium rounded border ${isLeading ? 'bg-green-600 text-white border-green-600 hover:bg-green-700' : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-50'}`}
                         >
                            Select Option
                         </button>
                       </>
                    )}
                  </div>
                );
             })}
          </div>
          
          <div className="border-t border-zinc-100 pt-4 flex space-x-3">
             <button onClick={() => handleAction('Defer')} className="px-4 py-2 bg-zinc-100 text-zinc-700 border border-zinc-200 text-xs font-medium rounded hover:bg-zinc-200">
                Defer decision
             </button>
             <button onClick={() => handleAction('Info')} className="px-4 py-2 bg-zinc-100 text-zinc-700 border border-zinc-200 text-xs font-medium rounded hover:bg-zinc-200">
                Request more information
             </button>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6 mb-8">
          <h2 className="text-sm font-semibold text-zinc-900 mb-4">DECISION HISTORY (SIMULATION / RESEARCH)</h2>
          <div className="space-y-3">
            {history.map(record => (
              <div key={record.recordId} className="border border-zinc-200 rounded p-4 text-sm">
                 <div className="flex justify-between mb-2">
                   <span className="font-semibold text-zinc-800">Day {record.simulationDay}</span>
                   <span className="text-zinc-500 text-xs">{new Date(record.timestamp).toLocaleString()}</span>
                 </div>
                 <div className="grid grid-cols-2 gap-4">
                   <div>
                     <span className="text-xs text-zinc-500 block">Status</span>
                     <span className="font-medium">{record.humanDecision.decisionStatus}</span>
                   </div>
                   <div>
                     <span className="text-xs text-zinc-500 block">Decision Maker</span>
                     <span>{record.humanDecision.decisionMaker}</span>
                   </div>
                   {record.humanDecision.decisionStatus === 'Decided' && (
                     <>
                       <div>
                         <span className="text-xs text-zinc-500 block">Aegis Leading Option</span>
                         <span>{record.situationSnapshot.availableAlternatives.find(a => a.id === record.situationSnapshot.leadingAlternativeId)?.name || 'None'}</span>
                       </div>
                       <div>
                         <span className="text-xs text-zinc-500 block">Human Selection</span>
                         <span>{record.situationSnapshot.availableAlternatives.find(a => a.id === record.humanDecision.selectedAlternativeId)?.name || 'Unknown'}</span>
                       </div>
                     </>
                   )}
                 </div>
                 <div className="mt-3 pt-3 border-t border-zinc-100 text-zinc-700">
                   <span className="text-xs text-zinc-500 block mb-1">Rationale</span>
                   {record.humanDecision.reason}
                 </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
