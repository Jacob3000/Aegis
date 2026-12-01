import React from 'react';
import { OutcomeRecord } from '../../domain/outcome';

export function OutcomeAnalysisView({ outcomes }: { outcomes: OutcomeRecord[] }) {
  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm mt-6">
      <h2 className="text-sm font-semibold text-zinc-900 mb-4">Outcome Analysis (Research)</h2>
      {outcomes.length === 0 ? (
        <div className="text-sm text-zinc-500 italic">No evaluated outcomes available.</div>
      ) : (
        <div className="space-y-4">
          {outcomes.map(outcome => (
            <div key={outcome.outcomeId} className="border border-zinc-100 rounded-lg p-4 bg-zinc-50/50">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-mono text-zinc-500">
                    D{outcome.startSimulationDay}—{outcome.evaluationEndSimulationDay}
                  </span>
                  <span className="px-2 py-0.5 bg-zinc-200 text-zinc-800 text-xs font-semibold uppercase tracking-wider rounded">
                    {outcome.interventionsDuringWindow.length > 0 ? outcome.interventionsDuringWindow[0].type : 'Unknown'}
                  </span>
                </div>
                <span className={`px-2 py-0.5 text-xs font-bold uppercase tracking-wider rounded border ${
                  outcome.classification === 'Improved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                  outcome.classification === 'Deteriorated' || outcome.classification === 'Failed' ? 'bg-red-50 text-red-700 border-red-200' :
                  outcome.classification === 'Stable' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                  'bg-zinc-100 text-zinc-600 border-zinc-200'
                }`}>
                  {outcome.classification}
                </span>
              </div>
              
              {outcome.outcomeStatus === 'Insufficient Follow-up' ? (
                <div className="text-sm text-zinc-600">Insufficient follow-up time to evaluate outcome.</div>
              ) : (
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-zinc-500 tracking-wider mb-1">Physical Trajectory</span>
                    <div className="text-zinc-700">
                      Degradation: {(outcome.metrics?.initialDegradation || 0).toFixed(2)} → {(outcome.metrics?.finalDegradation || 0).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-zinc-500 tracking-wider mb-1">Continuity</span>
                    <div className="text-zinc-700">
                      Downtime: {outcome.metrics?.maintenanceDowntime || 0} days
                    </div>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[10px] uppercase font-bold text-zinc-500 tracking-wider mb-1">Evaluation Notes</span>
                    <ul className="list-disc pl-4 text-zinc-600 space-y-1 text-xs">
                      {outcome.evaluationNotes.map((n, idx) => (
                         <li key={idx}>{n}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
