import React, { useState } from 'react';
import { DecisionObject, EpistemicState, EpistemicEvidence } from '../types';
import { 
  ArrowRight, 
  ArrowDown, 
  Search, 
  AlertTriangle, 
  HelpCircle,
  Eye,
  Activity,
  Lightbulb,
  TrendingUp,
  BrainCircuit,
  MessageSquare,
  ShieldCheck,
  ChevronRight,
  Database
} from 'lucide-react';

interface EvidenceWorkspaceProps {
  decision: DecisionObject;
  epistemicState: EpistemicState;
  onBack: () => void;
}

export function EvidenceWorkspace({ decision, epistemicState, onBack }: EvidenceWorkspaceProps) {
  const [analyticalMode, setAnalyticalMode] = useState(false);

  const getCategoryIcon = (category: EpistemicEvidence['category']) => {
    switch(category) {
      case 'Observation': return <Eye className="w-4 h-4" />;
      case 'Derived': return <Activity className="w-4 h-4" />;
      case 'Interpretation': return <Lightbulb className="w-4 h-4" />;
      case 'Prediction': return <TrendingUp className="w-4 h-4" />;
      case 'Assumption': return <BrainCircuit className="w-4 h-4" />;
      case 'Human Knowledge': return <MessageSquare className="w-4 h-4" />;
      default: return <Search className="w-4 h-4" />;
    }
  };

  const getCategoryColor = (category: EpistemicEvidence['category']) => {
    switch(category) {
      case 'Observation': return 'text-blue-700 bg-blue-50 border-blue-200';
      case 'Derived': return 'text-indigo-700 bg-indigo-50 border-indigo-200';
      case 'Interpretation': return 'text-purple-700 bg-purple-50 border-purple-200';
      case 'Prediction': return 'text-fuchsia-700 bg-fuchsia-50 border-fuchsia-200';
      case 'Assumption': return 'text-slate-700 bg-slate-100 border-slate-300';
      case 'Human Knowledge': return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      default: return 'text-zinc-700 bg-zinc-50 border-zinc-200';
    }
  };

  return (
    <div className="flex-1 flex flex-col h-screen bg-[#fafafa] overflow-hidden">
      {/* Header */}
      <header className="px-12 pt-10 pb-6 border-b border-zinc-200 bg-white shadow-sm z-10 shrink-0">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <button 
              onClick={onBack}
              className="flex items-center text-sm font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
            >
              <ArrowRight className="w-4 h-4 mr-2 rotate-180" /> Back to Decision Workspace
            </button>
            <div className="flex items-center space-x-2">
              <span className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mr-2">Experience Mode</span>
              <button 
                onClick={() => setAnalyticalMode(false)}
                className={`px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-colors ${!analyticalMode ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'}`}
              >
                Balanced
              </button>
              <button 
                onClick={() => setAnalyticalMode(true)}
                className={`px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-colors ${analyticalMode ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'}`}
              >
                Analytical
              </button>
            </div>
          </div>
          <div className="flex items-center space-x-2 text-xs font-bold tracking-widest text-zinc-400 uppercase mb-2">
            <span>Epistemic State</span>
            <span>/</span>
            <span>Evidence & Uncertainty</span>
          </div>
          <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight">
            {decision.title}
          </h1>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-12 py-10 custom-scrollbar">
        <div className="max-w-6xl mx-auto space-y-12 pb-20">
          
          {/* 1. Logical Chain */}
          <section>
            <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest mb-6">Logical Chain</h2>
            <div className="flex items-start justify-between relative bg-white p-8 rounded-xl border border-zinc-200 shadow-sm">
              <div className="absolute top-1/2 left-10 right-10 h-0.5 bg-zinc-100 -translate-y-1/2" />
              
              {[
                { type: 'Observation', text: epistemicState.logicalChain.observation },
                { type: 'Derived', text: epistemicState.logicalChain.derived },
                { type: 'Interpretation', text: epistemicState.logicalChain.interpretation },
                { type: 'Prediction', text: epistemicState.logicalChain.prediction },
                { type: 'Implication', text: epistemicState.logicalChain.implication }
              ].map((step, idx) => (
                <div key={idx} className="relative z-10 w-48 group">
                  <div className="w-4 h-4 bg-white border-2 border-zinc-300 rounded-full mx-auto mb-4 group-hover:border-zinc-900 transition-colors" />
                  <div className="text-center">
                    <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-2">{step.type}</div>
                    <p className="text-xs text-zinc-700 font-medium leading-relaxed">{step.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-12 gap-10">
            {/* 2. Evidence Ledger */}
            <div className="col-span-12 lg:col-span-7 space-y-8">
              <section>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Evidence Ledger</h2>
                </div>
                
                {epistemicState.conflicts.length > 0 && (
                  <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                    <div className="flex items-center space-x-2 text-red-800 font-bold text-xs uppercase tracking-widest mb-3">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Conflicting Evidence Detected</span>
                    </div>
                    {epistemicState.conflicts.map(conflict => (
                      <div key={conflict.id} className="space-y-2">
                        <p className="text-sm text-red-900 font-medium">{conflict.description}</p>
                        <div className="p-3 bg-white/60 rounded border border-red-100">
                          <span className="text-[10px] font-bold text-red-700/70 uppercase tracking-widest block mb-1">Possible Explanation</span>
                          <p className="text-xs text-red-900/80">{conflict.possibleExplanation}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-4">
                  {epistemicState.evidence.map(item => (
                    <div key={item.id} className={`bg-white rounded-xl border shadow-sm p-6 relative overflow-hidden ${
                      item.conflictId ? 'border-red-300 ring-1 ring-red-100' : 'border-zinc-200'
                    }`}>
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center space-x-3">
                          <div className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${getCategoryColor(item.category)}`}>
                            {getCategoryIcon(item.category)}
                            <span>{item.category}</span>
                          </div>
                          {item.conflictId && (
                            <div className="px-2 py-1 rounded text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 uppercase tracking-wider">
                              In Conflict
                            </div>
                          )}
                        </div>
                        {item.decisionImpact && (
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded ${
                            item.decisionImpact === 'High' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-600'
                          }`}>
                            Impact: {item.decisionImpact}
                          </span>
                        )}
                      </div>
                      
                      <h3 className="text-sm font-bold text-zinc-900 mb-1.5">{item.title}</h3>
                      <p className="text-sm text-zinc-600 leading-relaxed mb-4">{item.description}</p>
                      
                      {analyticalMode && item.provenance && (
                        <div className="mt-4 pt-4 border-t border-zinc-100 grid grid-cols-2 gap-4">
                          <div>
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Source</span>
                            <span className="text-xs font-mono text-zinc-700 flex items-center">
                              <Database className="w-3 h-3 mr-1.5" />
                              {item.provenance.source}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Data Quality</span>
                            <span className={`text-xs font-semibold ${
                              item.provenance.dataQuality === 'High' ? 'text-emerald-600' : 
                              item.provenance.dataQuality === 'Medium' ? 'text-amber-600' : 'text-red-600'
                            }`}>
                              {item.provenance.dataQuality}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Collected</span>
                            <span className="text-xs font-mono text-zinc-500">{item.provenance.timestamp}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Context</span>
                            <span className="text-xs text-zinc-500">{item.provenance.operatingContext}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* 3. Uncertainty & Context */}
            <div className="col-span-12 lg:col-span-5 space-y-8">
              
              <section>
                <div className="flex items-center space-x-2 mb-6">
                  <HelpCircle className="w-5 h-5 text-zinc-900" />
                  <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Uncertainty & Gaps</h2>
                </div>
                
                <div className="space-y-4">
                  {epistemicState.uncertainties.map(unc => (
                    <div key={unc.id} className="bg-amber-50/50 rounded-xl border border-amber-200/60 p-6 shadow-sm">
                      <div className="flex justify-between items-start mb-3">
                        <h3 className="text-sm font-bold text-amber-900">{unc.title}</h3>
                        <span className="px-2 py-1 bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-widest rounded border border-amber-200">
                          {unc.level} Uncertainty
                        </span>
                      </div>
                      
                      <div className="mb-4">
                        <span className="text-[10px] font-bold text-amber-700/70 uppercase tracking-widest block mb-2">Primary Drivers</span>
                        <ul className="space-y-1.5">
                          {unc.drivers.map((driver, i) => (
                            <li key={i} className="text-xs text-amber-800 flex items-start">
                              <span className="mr-2 text-amber-500">•</span>
                              {driver}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mb-4 p-3 bg-white/60 rounded border border-amber-100/50">
                        <span className="text-[10px] font-bold text-amber-700/70 uppercase tracking-widest block mb-1">Decision Impact: {unc.decisionImpact}</span>
                        <p className="text-xs text-amber-900 leading-relaxed">{unc.impactReason}</p>
                      </div>

                      {unc.potentialInformation && (
                        <div className="border-t border-amber-200/50 pt-4 mt-4">
                          <span className="text-[10px] font-bold text-amber-700/70 uppercase tracking-widest block mb-2">Highest Value Information</span>
                          <div className="bg-white p-3 rounded border border-amber-100 shadow-sm">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-semibold text-zinc-900">{unc.potentialInformation.name}</span>
                            </div>
                            <p className="text-xs text-zinc-600 mb-2">{unc.potentialInformation.expectedEffect}</p>
                            <div className="text-[10px] font-mono font-medium text-zinc-400 uppercase">
                              Est: {unc.potentialInformation.costTime}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <div className="flex items-center space-x-2 mb-6">
                  <BrainCircuit className="w-5 h-5 text-zinc-900" />
                  <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Active Assumptions</h2>
                </div>
                
                <div className="space-y-4">
                  {epistemicState.assumptions.map(assump => (
                    <div key={assump.id} className="bg-white rounded-xl border border-zinc-200 p-5 shadow-sm">
                      <div className="flex items-start space-x-3 mb-2">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border mt-0.5 ${
                          assump.status === 'Active' ? 'bg-zinc-100 text-zinc-700 border-zinc-200' : 'bg-red-50 text-red-700 border-red-200'
                        }`}>
                          {assump.status}
                        </span>
                        <p className="text-sm text-zinc-900 font-medium leading-relaxed">{assump.description}</p>
                      </div>
                      <div className="pl-14">
                        <p className="text-xs text-zinc-500 leading-relaxed"><span className="font-semibold text-zinc-700">Why it matters:</span> {assump.whyItMatters}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {analyticalMode && (
                <section className="bg-zinc-900 text-white p-6 rounded-xl shadow-lg border border-zinc-800">
                  <h2 className="text-sm font-bold text-zinc-100 uppercase tracking-widest mb-6">Confidence Evolution</h2>
                  <div className="space-y-4 relative">
                    <div className="absolute top-2 bottom-2 left-[5px] w-px bg-zinc-800" />
                    {epistemicState.confidenceEvolution.map((ev, idx) => (
                      <div key={idx} className="relative pl-6">
                        <div className="absolute left-[1px] top-1.5 w-2 h-2 rounded-full bg-zinc-400 ring-4 ring-zinc-900" />
                        <div className="flex justify-between items-start mb-1">
                          <span className="text-[10px] font-mono text-zinc-500">{ev.timestamp}</span>
                          <span className="text-xs font-bold text-zinc-300">{ev.value}%</span>
                        </div>
                        <p className="text-xs text-zinc-400">{ev.trigger}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
