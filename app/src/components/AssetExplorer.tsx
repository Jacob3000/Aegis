import React from 'react';
import { AssetObject } from '../types';
import { 
  ArrowRight, 
  Activity, 
  ShieldAlert, 
  Search, 
  Clock, 
  Settings, 
  History, 
  BarChart2, 
  Wrench,
  Target,
  FileText,
  Cpu,
  CheckCircle2
} from 'lucide-react';

interface AssetExplorerProps {
  asset?: AssetObject | null;
  onNavigateToDecision: (decisionId: string) => void;
}

export function AssetExplorer({ asset, onNavigateToDecision }: AssetExplorerProps) {
  if (!asset) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-screen bg-[#fafafa] p-8 text-zinc-600">
        <div className="w-16 h-16 bg-zinc-100 border border-zinc-200 rounded-2xl flex items-center justify-center mb-4 shadow-sm">
          <Cpu className="w-8 h-8 text-zinc-500 animate-pulse" />
        </div>
        <h2 className="text-xl font-bold text-zinc-900 mb-2">Simulation Asset Telemetry</h2>
        <p className="text-sm text-zinc-500 max-w-md text-center mb-6">
          Initializing asset parameters from simulation telemetry feed...
        </p>
      </div>
    );
  }

  const openDecisionIds = asset.openDecisionIds || [];
  const history = asset.history || [];
  const informationGaps = asset.informationGaps || [];
  const evidenceSummary = asset.evidenceSummary || [];
  const missionContext = asset.missionContext || { role: 'Continuous generation and structural integrity.', impact: 'High' };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#fafafa]">
      
      {/* Header Context */}
      <header className="px-12 pt-10 pb-6 border-b border-zinc-200 shrink-0 bg-white shadow-sm z-10">
        <div className="max-w-6xl mx-auto flex items-start justify-between">
          <div>
            <div className="flex items-center space-x-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase mb-4">
              <span className="text-zinc-900">{asset.type || 'Asset'}</span>
              <span>/</span>
              <span>{asset.location || 'Site Alpha'}</span>
            </div>
            <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight mb-3">
              {asset.name || 'Industrial Asset'}
            </h1>
            
            <div className="flex flex-wrap gap-4 items-center mt-6">
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-zinc-50 rounded text-xs font-medium text-zinc-700 border border-zinc-200">
                <span className="text-zinc-500">Current State:</span>
                <span className={`font-bold uppercase tracking-wider ${
                  asset.currentState === 'Degrading' ? 'text-amber-700' : 
                  asset.currentState === 'Critical' ? 'text-red-700' : 'text-zinc-900'
                }`}>{asset.currentState || 'Stable'}</span>
              </div>
              
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-zinc-50 rounded text-xs font-medium text-zinc-700 border border-zinc-200">
                <span className="text-zinc-500">Mission Importance:</span>
                <span className="font-bold uppercase tracking-wider text-zinc-900">{missionContext.impact}</span>
              </div>
              
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-zinc-50 rounded text-xs font-medium text-zinc-700 border border-zinc-200">
                <span className="text-zinc-500">Open Decisions:</span>
                <span className="font-bold text-zinc-900">{openDecisionIds.length}</span>
              </div>
            </div>
          </div>
          
          <div className="bg-white border border-zinc-200 p-4 rounded-lg shadow-sm w-72 shrink-0">
            <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-2 flex items-center">
              <Target className="w-3.5 h-3.5 mr-1.5 text-zinc-500" />
              Mission Role
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed mb-3">
              {missionContext.role}
            </p>
            <button className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 flex items-center transition-colors">
              View Mission Context <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-12 py-10 custom-scrollbar scroll-smooth">
        <div className="max-w-6xl mx-auto grid grid-cols-12 gap-10 pb-20">
          
          {/* Primary Column */}
          <div className="col-span-12 lg:col-span-7 space-y-10">
            
            {/* 1. Current State Explanation */}
            <section>
              <div className="flex items-center space-x-2 mb-4">
                <Activity className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Current State Assessment</h2>
              </div>
              <div className="bg-zinc-900 text-white p-8 rounded-xl shadow-lg border border-zinc-800">
                <div className="flex items-start justify-between mb-6">
                  <div className="flex items-center space-x-3">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">State</span>
                    <span className="px-2 py-1 bg-amber-500/20 text-amber-300 text-xs font-bold uppercase tracking-widest border border-amber-500/30 rounded">
                      {asset.currentState || 'Stable'}
                    </span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Confidence</span>
                    <span className="text-xl font-light text-zinc-100">{asset.stateConfidence ?? 85}%</span>
                  </div>
                </div>
                <p className="text-lg font-medium leading-relaxed text-zinc-100 border-t border-zinc-800 pt-6">
                  {asset.stateExplanation || 'Asset telemetry operating within standard limits.'}
                </p>
              </div>
            </section>

            {/* 2. Open Decisions */}
            <section>
              <div className="flex items-center space-x-2 mb-4">
                <ShieldAlert className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Associated Decisions</h2>
              </div>
              <div className="space-y-4">
                {openDecisionIds.length === 0 ? (
                  <div className="p-6 bg-white border border-zinc-200 rounded-xl shadow-sm text-center py-8">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                    <h3 className="font-semibold text-zinc-900 text-sm">No Pending Decisions</h3>
                    <p className="text-xs text-zinc-500 mt-1">Telemetry indicates nominal operation. No active interventions required at this time.</p>
                  </div>
                ) : (
                  openDecisionIds.map((id) => (
                    <div key={id} className="p-6 bg-white border-2 border-zinc-900 rounded-xl shadow-sm relative overflow-hidden group">
                      <div className="absolute top-0 right-0 px-3 py-1 bg-zinc-900 text-white text-[10px] font-bold tracking-widest uppercase rounded-bl">Action Required</div>
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-semibold text-zinc-900 mb-2">High-Pressure Compressor Vibration Anomaly</h3>
                          <p className="text-sm text-zinc-600 mb-4">Decision window closes in 42 hours before the next prolonged high-demand dispatch period begins.</p>
                          <div className="flex items-center space-x-3">
                            <span className="text-xs font-semibold text-amber-700 uppercase tracking-wider bg-amber-50 px-2.5 py-1 rounded border border-amber-100">
                              Priority: Critical
                            </span>
                          </div>
                        </div>
                        <button 
                          onClick={() => onNavigateToDecision(id)}
                          className="flex items-center px-4 py-2 bg-zinc-50 text-zinc-900 text-sm font-medium rounded border border-zinc-200 hover:bg-zinc-100 transition-colors"
                        >
                          Review Decision <ArrowRight className="w-4 h-4 ml-2 text-zinc-500" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* 3. Asset History */}
            <section>
              <div className="flex items-center space-x-2 mb-4">
                <History className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Chronological History</h2>
              </div>
              <div className="bg-white p-8 rounded-xl border border-zinc-200 shadow-sm relative">
                {history.length === 0 ? (
                  <div className="text-center py-6 text-xs text-zinc-500">
                    No recorded events for this asset yet.
                  </div>
                ) : (
                  <>
                    <div className="absolute top-8 bottom-8 left-[39px] w-px bg-zinc-200" />
                    <div className="space-y-8 relative">
                      {history.map((event) => (
                        <div key={event.id} className="relative flex items-start group">
                          <div className={`absolute left-[35px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white z-10 transition-colors ${
                            event.type === 'Decision' ? 'bg-zinc-900' :
                            event.type === 'Failure' ? 'bg-red-500' :
                            event.type === 'Inspection' ? 'bg-emerald-500' : 'bg-zinc-400'
                          }`} />
                          
                          <div className="w-24 shrink-0 text-right pr-12 pt-0.5">
                            <span className="text-xs font-mono text-zinc-500">
                              {new Date(event.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                          </div>
                          
                          <div className="flex-1 pl-6">
                            <div className="mb-1 flex items-center space-x-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-zinc-100 text-zinc-600 border border-zinc-200/60">
                                {event.type}
                              </span>
                            </div>
                            <h3 className="text-sm font-semibold text-zinc-900 mb-1">{event.title}</h3>
                            <p className="text-sm text-zinc-600 leading-relaxed">{event.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>

          </div>

          {/* Context Column */}
          <div className="col-span-12 lg:col-span-5 space-y-8">
            
            {/* Uncertainty & Gaps */}
            <section className="bg-amber-50/50 p-6 rounded-xl border border-amber-100/50">
              <div className="flex items-center space-x-2 mb-4">
                <Search className="w-5 h-5 text-amber-700" />
                <h2 className="text-sm font-bold text-amber-900 uppercase tracking-widest">What Aegis Doesn't Know</h2>
              </div>
              <div className="space-y-4">
                {informationGaps.length === 0 ? (
                  <div className="bg-white rounded-lg p-4 border border-amber-200/50 shadow-sm text-center">
                    <p className="text-xs text-zinc-500">All primary information channels reporting full telemetry.</p>
                  </div>
                ) : (
                  informationGaps.map(gap => (
                    <div key={gap.id} className="bg-white rounded-lg p-4 border border-amber-200/50 shadow-sm">
                      <h3 className="text-sm font-medium text-amber-900 mb-2">{gap.description}</h3>
                      <div className="text-xs text-amber-700/80 mb-3 leading-relaxed">
                        {gap.valueReasoning}
                      </div>
                      <div className="inline-flex items-center space-x-1.5 bg-amber-50 border border-amber-100 px-2.5 py-1 rounded">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700/70">Highest Value Information</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Evidence Summary */}
            <section className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm">
              <div className="flex items-center space-x-2 mb-6">
                <BarChart2 className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Key Evidence Drivers</h2>
              </div>
              <div className="space-y-4">
                {evidenceSummary.length === 0 ? (
                  <div className="text-center py-4 text-xs text-zinc-500">
                    No sensor telemetry recorded yet.
                  </div>
                ) : (
                  evidenceSummary.map(ev => (
                    <div key={ev.id} className="border-b border-zinc-100 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-start justify-between mb-1.5">
                        <h3 className="text-sm font-semibold text-zinc-900">{ev.name}</h3>
                        <div className="text-right">
                          <span className={`text-sm font-mono font-medium ${
                            ev.trend === 'up' ? 'text-amber-600' : 'text-zinc-600'
                          }`}>
                            {ev.value}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-600 leading-relaxed mb-2">{ev.relevance}</p>
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                        <span className="text-zinc-400 font-mono">
                          {new Date(ev.lastUpdate).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className={`px-2 py-0.5 rounded ${
                          ev.dataQuality === 'High' ? 'text-emerald-700 bg-emerald-50' : 
                          ev.dataQuality === 'Limited' ? 'text-amber-700 bg-amber-50' : 'text-zinc-500 bg-zinc-50'
                        }`}>
                          Quality: {ev.dataQuality}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <button className="w-full mt-4 py-2 border border-zinc-200 rounded text-xs font-bold text-zinc-500 uppercase tracking-widest hover:bg-zinc-50 transition-colors">
                Explore Detailed Sensor Data
              </button>
            </section>

            {/* Human Observations Input */}
            <section className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm">
               <div className="flex items-center space-x-2 mb-4">
                <Wrench className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Human Context</h2>
              </div>
              <p className="text-xs text-zinc-500 mb-4 leading-relaxed">
                Add engineering observations, physical symptoms, or relevant operational context not captured by telemetry.
              </p>
              <textarea 
                className="w-full p-3 border border-zinc-200 rounded-lg text-sm bg-zinc-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900 min-h-[100px] resize-none mb-3"
                placeholder="E.g., 'Technicians reported unusual noise during startup sequence...'"
              />
              <button className="px-4 py-2 bg-zinc-900 text-white rounded text-sm font-medium hover:bg-zinc-800 transition-colors">
                Add Observation
              </button>
            </section>

          </div>
        </div>
      </div>
    </div>
  );
}
