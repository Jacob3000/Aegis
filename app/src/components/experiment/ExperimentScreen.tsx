import React, { useState, useMemo } from 'react';
import { PREDEFINED_SCENARIOS } from '../../experiment/scenarioLibrary';
import { ExperimentRunner } from '../../experiment/runner';
import { ExperimentRun } from '../../experiment/models';
import { Play, Activity, Clock, CheckCircle2, XCircle, AlertCircle, RefreshCw } from 'lucide-react';

const runner = new ExperimentRunner();

export function ExperimentScreen() {
  const [activeTab, setActiveTab] = useState<'library' | 'history' | 'compare'>('library');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const history = useMemo(() => runner.getHistory(), [refreshKey, activeTab]);

  const handleRun = async (scenarioId: string) => {
    const scenario = PREDEFINED_SCENARIOS.find(s => s.scenarioId === scenarioId);
    if (!scenario) return;
    
    setRunningId(scenarioId);
    // Simulate slight delay for UI feedback
    setTimeout(() => {
      runner.runExperiment(scenario);
      setRunningId(null);
      setRefreshKey(k => k + 1);
      setActiveTab('history');
    }, 500);
  };

  if (selectedRunId) {
    const run = history.find(r => r.experimentId === selectedRunId);
    if (!run) return <div>Run not found</div>;
    return (
      <div className="flex-1 overflow-y-auto bg-zinc-50 p-8">
        <button 
          onClick={() => setSelectedRunId(null)}
          className="text-sm font-medium text-purple-600 hover:text-purple-700 mb-6 flex items-center"
        >
          ← Back to History
        </button>
        
        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm mb-6">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h1 className="text-xl font-semibold text-zinc-900">{run.experimentId}</h1>
              <p className="text-sm text-zinc-500">Scenario: {run.scenarioId}</p>
            </div>
            <div className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center space-x-1 ${run.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : run.status === 'Failed' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
              {run.status === 'Completed' ? <CheckCircle2 className="w-3 h-3" /> : run.status === 'Failed' ? <XCircle className="w-3 h-3" /> : <RefreshCw className="w-3 h-3 animate-spin" />}
              <span>{run.status}</span>
            </div>
          </div>
          
          <div className="grid grid-cols-4 gap-4">
             <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-100">
               <div className="text-xs text-zinc-500 mb-1">Final Actual Condition</div>
               <div className="font-semibold">{run.summary?.finalGroundTruthCondition || 'N/A'}</div>
             </div>
             <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-100">
               <div className="text-xs text-zinc-500 mb-1">Final Estimated Condition</div>
               <div className="font-semibold">{run.summary?.finalEstimatedCondition || 'N/A'}</div>
             </div>
             <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-100">
               <div className="text-xs text-zinc-500 mb-1">Final Actual Deg.</div>
               <div className="font-semibold">{run.summary?.finalGroundTruthDegradation?.toFixed(3) || 'N/A'}</div>
             </div>
             <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-100">
               <div className="text-xs text-zinc-500 mb-1">Final Estimated Deg.</div>
               <div className="font-semibold">{run.summary?.finalEstimatedDegradation?.toFixed(3) || 'N/A'}</div>
             </div>
          </div>
        </div>
        
        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm">
           <h2 className="text-sm font-semibold text-zinc-900 mb-4">Configuration Snapshot</h2>
           <pre className="text-xs bg-zinc-900 text-zinc-300 p-4 rounded-lg overflow-x-auto">
             {JSON.stringify(run.configurationSnapshot, null, 2)}
           </pre>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-zinc-50 overflow-hidden font-sans">
      <div className="bg-white border-b border-zinc-200 px-8 py-6 shrink-0">
        <h1 className="text-2xl font-semibold text-zinc-900">Aegis Experiment Framework</h1>
        <p className="text-zinc-500 text-sm mt-1">Stage 3G: Controlled Engineering Scenarios & Evaluation</p>
        
        <div className="flex space-x-6 mt-6 border-b border-zinc-200">
          <button 
            onClick={() => setActiveTab('library')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'library' ? 'border-purple-600 text-purple-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
          >
            Scenario Library
          </button>
          <button 
            onClick={() => setActiveTab('history')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'history' ? 'border-purple-600 text-purple-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
          >
            Experiment History
          </button>
          <button 
            onClick={() => setActiveTab('compare')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'compare' ? 'border-purple-600 text-purple-700' : 'border-transparent text-zinc-500 hover:text-zinc-700'}`}
          >
            Run Comparison
          </button>
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-8">
        {activeTab === 'library' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {PREDEFINED_SCENARIOS.map(scenario => (
              <div key={scenario.scenarioId} className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="text-lg font-semibold text-zinc-900">{scenario.name}</h3>
                  <span className="bg-zinc-100 text-zinc-600 text-xs font-semibold px-2 py-1 rounded">
                    {scenario.type}
                  </span>
                </div>
                <p className="text-sm text-zinc-500 mb-6 h-10">{scenario.description}</p>
                
                <div className="grid grid-cols-2 gap-y-2 text-xs text-zinc-600 mb-6">
                  <div className="flex items-center space-x-2">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{scenario.durationDays} Days</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Activity className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Degradation: {scenario.configuration.degradationProfile || 'Gradual'}</span>
                  </div>
                </div>
                
                <button 
                  onClick={() => handleRun(scenario.scenarioId)}
                  disabled={runningId === scenario.scenarioId}
                  className="w-full bg-purple-600 hover:bg-purple-700 text-white font-medium text-sm py-2 px-4 rounded-lg flex items-center justify-center transition-colors disabled:opacity-50"
                >
                  {runningId === scenario.scenarioId ? (
                    <><RefreshCw className="w-4 h-4 mr-2 animate-spin" /> Running...</>
                  ) : (
                    <><Play className="w-4 h-4 mr-2" /> Run Experiment</>
                  )}
                </button>
              </div>
            ))}
          </div>

        ) : activeTab === 'compare' ? (
          <div>
            <h2 className="text-lg font-semibold mb-4">Run Comparison</h2>
            {history.length < 2 ? (
              <p className="text-zinc-500 text-sm">Need at least 2 completed runs to compare.</p>
            ) : (
              <div className="grid grid-cols-2 gap-6">
                 <div className="bg-white border rounded-xl p-6">
                   <h3 className="font-semibold text-sm mb-4">Run A: {history[history.length - 2].experimentId} ({history[history.length - 2].scenarioId})</h3>
                   <div className="space-y-2 text-sm text-zinc-700">
                     <p>Final GT Deg: {history[history.length - 2].summary?.finalGroundTruthDegradation?.toFixed(3)}</p>
                     <p>Final Est Deg: {history[history.length - 2].summary?.finalEstimatedDegradation?.toFixed(3)}</p>
                   </div>
                 </div>
                 <div className="bg-white border rounded-xl p-6">
                   <h3 className="font-semibold text-sm mb-4">Run B: {history[history.length - 1].experimentId} ({history[history.length - 1].scenarioId})</h3>
                   <div className="space-y-2 text-sm text-zinc-700">
                     <p>Final GT Deg: {history[history.length - 1].summary?.finalGroundTruthDegradation?.toFixed(3)}</p>
                     <p>Final Est Deg: {history[history.length - 1].summary?.finalEstimatedDegradation?.toFixed(3)}</p>
                   </div>
                 </div>
              </div>
            )}
          </div>
        ) : (
          <div>
            {history.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-zinc-400">
                <Activity className="w-12 h-12 mb-4 opacity-20" />
                <p>No experiments run yet.</p>
                <button onClick={() => setActiveTab('library')} className="mt-4 text-purple-600 font-medium text-sm">Go to Library</button>
              </div>
            ) : (
              <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                      <th className="p-4">Experiment ID</th>
                      <th className="p-4">Scenario</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Final GT Condition</th>
                      <th className="p-4">Final Est Condition</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {[...history].reverse().map(run => (
                      <tr key={run.experimentId} className="hover:bg-zinc-50 transition-colors group">
                        <td className="p-4 text-sm font-mono text-purple-600 font-medium">{run.experimentId}</td>
                        <td className="p-4 text-sm text-zinc-700">
                          {PREDEFINED_SCENARIOS.find(s => s.scenarioId === run.scenarioId)?.name || run.scenarioId}
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${run.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : run.status === 'Failed' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                            {run.status}
                          </span>
                        </td>
                        <td className="p-4 text-sm text-zinc-700">{run.summary?.finalGroundTruthCondition || '-'}</td>
                        <td className="p-4 text-sm text-zinc-700">{run.summary?.finalEstimatedCondition || '-'}</td>
                        <td className="p-4 text-right">
                          <button 
                            onClick={() => setSelectedRunId(run.experimentId)}
                            className="text-xs font-medium text-purple-600 hover:text-purple-800 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
