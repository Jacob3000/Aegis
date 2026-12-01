import React, { useState } from 'react';
import { DecisionObject, ReasoningState, ReasoningEventFull, ReasoningEventType } from '../types';
import { 
  ArrowRight, 
  BrainCircuit, 
  Eye, 
  Activity, 
  Lightbulb, 
  MessageSquare,
  TrendingUp,
  Target,
  UserCircle2,
  CheckCircle,
  AlertTriangle,
  Database,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  HelpCircle,
  GitMerge
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ReasoningWorkspaceProps {
  decision: DecisionObject;
  reasoningState: ReasoningState;
  onBack: () => void;
}

export function ReasoningWorkspace({ decision, reasoningState, onBack }: ReasoningWorkspaceProps) {
  const [analyticalMode, setAnalyticalMode] = useState(false);
  const [expandedEvents, setExpandedEvents] = useState<Record<string, boolean>>({});

  const toggleEvent = (id: string) => {
    setExpandedEvents(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const getEventIcon = (type: ReasoningEventType) => {
    switch (type) {
      case 'Observation': return <Eye className="w-4 h-4" />;
      case 'Evidence': return <Database className="w-4 h-4" />;
      case 'Interpretation': return <Activity className="w-4 h-4" />;
      case 'Belief Update': return <BrainCircuit className="w-4 h-4" />;
      case 'Prediction Update': return <TrendingUp className="w-4 h-4" />;
      case 'Recommendation Change': return <Target className="w-4 h-4" />;
      case 'Human Input': return <UserCircle2 className="w-4 h-4" />;
      case 'Decision': return <CheckCircle className="w-4 h-4" />;
      case 'Outcome': return <ShieldCheck className="w-4 h-4" />;
      case 'Learning': return <Lightbulb className="w-4 h-4" />;
      default: return <BrainCircuit className="w-4 h-4" />;
    }
  };

  const getEventStyle = (type: ReasoningEventType, isContradictory?: boolean) => {
    if (isContradictory) return 'bg-red-50 text-red-700 border-red-200';
    switch (type) {
      case 'Observation':
      case 'Evidence': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Interpretation':
      case 'Belief Update': return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'Prediction Update': return 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200';
      case 'Recommendation Change': return 'bg-zinc-900 text-white border-zinc-900';
      case 'Human Input': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Outcome':
      case 'Decision': return 'bg-zinc-100 text-zinc-800 border-zinc-300';
      case 'Learning': return 'bg-amber-50 text-amber-700 border-amber-200';
      default: return 'bg-zinc-50 text-zinc-700 border-zinc-200';
    }
  };

  return (
    <div className="flex-1 flex flex-col h-screen bg-[#fafafa] overflow-hidden">
      {/* Header */}
      <header className="px-12 pt-10 pb-6 border-b border-zinc-200 bg-white shadow-sm z-10 shrink-0">
        <div className="max-w-4xl mx-auto">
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
            <span>Reasoning Evolution</span>
          </div>
          <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight">
            Reasoning Timeline & Belief Evolution
          </h1>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-12 py-10 custom-scrollbar pb-32">
        <div className="max-w-4xl mx-auto space-y-10">

          {/* Reasoning Summary */}
          <section className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm">
            <h2 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-3">Reasoning Summary</h2>
            <p className="text-sm text-zinc-700 leading-relaxed font-medium">
              {reasoningState.summary}
            </p>
          </section>

          {/* Current Belief Snapshot */}
          <section className="bg-zinc-900 text-white p-8 rounded-xl shadow-lg border border-zinc-800">
            <div className="flex items-start justify-between mb-6">
              <h2 className="text-xs font-bold text-zinc-400 uppercase tracking-widest flex items-center">
                <ShieldCheck className="w-4 h-4 mr-2" /> Current State Estimate
              </h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <p className="text-xl font-medium text-zinc-50 mb-4">{reasoningState.currentBelief.estimate}</p>
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Confidence:</span>
                  <span className="text-lg font-light text-white">{reasoningState.currentBelief.confidence}%</span>
                </div>
              </div>
              <div className="border-l border-zinc-800 pl-8">
                <span className="text-xs font-bold text-emerald-500 uppercase tracking-widest block mb-2">Current Recommendation</span>
                <p className="text-sm text-zinc-300 font-medium">{reasoningState.currentBelief.recommendation}</p>
              </div>
            </div>
          </section>

          {/* Timeline */}
          <section>
            <h2 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-6">Evolution History</h2>
            
            <div className="relative pl-6 md:pl-28 space-y-8">
              <div className="absolute top-2 bottom-0 left-[15px] md:left-[95px] w-px bg-zinc-200" />
              
              {reasoningState.timeline.map((event) => {
                const isExpanded = expandedEvents[event.id] || false;
                const styleClass = getEventStyle(event.type, event.isContradictory);
                
                return (
                  <div key={event.id} className="relative group">
                    {/* Node */}
                    <div className="absolute left-[-25px] md:left-[55px] top-4 w-3.5 h-3.5 rounded-full border-2 border-white bg-zinc-400 group-hover:bg-zinc-800 transition-colors z-10" />
                    
                    {/* Timestamp */}
                    <div className="hidden md:block absolute left-[-80px] top-3.5 w-[120px] text-right pr-6">
                      <span className="text-xs font-mono text-zinc-500">
                        {new Date(event.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}<br/>
                        {new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {/* Card */}
                    <div className={`bg-white rounded-xl border p-5 shadow-sm ml-4 transition-all ${
                      event.isContradictory ? 'border-red-200 shadow-red-50/50' : 'border-zinc-200'
                    }`}>
                      <div className="flex flex-wrap items-start justify-between mb-3 gap-2">
                        <div className="flex items-center space-x-2">
                          <span className={`inline-flex items-center px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider border ${styleClass}`}>
                            <span className="mr-1.5">{getEventIcon(event.type)}</span>
                            {event.type}
                          </span>
                          
                          {event.isContradictory && (
                            <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-red-600 bg-red-50 px-2 py-1 rounded uppercase tracking-wider">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Contradicts Hypothesis</span>
                            </span>
                          )}

                          {event.humanSource && (
                            <span className="text-xs font-medium text-zinc-500 ml-2">
                              from <span className="font-semibold text-zinc-900">{event.humanSource}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="text-sm font-bold text-zinc-900 mb-2">{event.title}</h3>
                      <p className={`text-sm leading-relaxed ${event.type === 'Human Input' ? 'text-zinc-800 italic font-medium' : 'text-zinc-600'}`}>
                        {event.description}
                      </p>

                      {/* Expandable Details for Belief / Recommendation Updates */}
                      {(event.type === 'Belief Update' || event.type === 'Recommendation Change' || analyticalMode) && (
                        <div className="mt-4 pt-4 border-t border-zinc-100">
                          {((event.beliefBefore && event.beliefAfter) || (event.recommendationBefore && event.recommendationAfter)) ? (
                            <button 
                              onClick={() => toggleEvent(event.id)}
                              className="flex items-center text-[10px] font-bold text-zinc-500 uppercase tracking-widest hover:text-zinc-900 transition-colors"
                            >
                              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 mr-1" /> : <ChevronRight className="w-3.5 h-3.5 mr-1" />}
                              {event.type === 'Belief Update' ? 'Why did this change?' : 'View change details'}
                            </button>
                          ) : analyticalMode && event.analyticalDetails ? (
                             <button 
                              onClick={() => toggleEvent(event.id)}
                              className="flex items-center text-[10px] font-bold text-zinc-500 uppercase tracking-widest hover:text-zinc-900 transition-colors"
                            >
                              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 mr-1" /> : <ChevronRight className="w-3.5 h-3.5 mr-1" />}
                              View Analytical Details
                            </button>
                          ) : null}

                          <AnimatePresence>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="overflow-hidden"
                              >
                                <div className="pt-4 space-y-4">
                                  {event.beliefBefore && event.beliefAfter && (
                                    <div className="grid grid-cols-2 gap-4">
                                      <div className="bg-zinc-50 p-3 rounded border border-zinc-200">
                                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Previous Belief</span>
                                        <p className="text-xs text-zinc-700 font-medium mb-2">{event.beliefBefore}</p>
                                        <div className="text-[10px] font-bold text-zinc-500">Conf: {event.confidenceBefore}%</div>
                                      </div>
                                      <div className="bg-purple-50/50 p-3 rounded border border-purple-100 relative">
                                        <div className="absolute -left-3.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full border border-zinc-200 flex items-center justify-center shadow-sm z-10">
                                          <ArrowRight className="w-2 h-2 text-zinc-400" />
                                        </div>
                                        <span className="text-[10px] font-bold text-purple-700/70 uppercase tracking-widest block mb-1">Updated Belief</span>
                                        <p className="text-xs text-purple-900 font-medium mb-2">{event.beliefAfter}</p>
                                        <div className="text-[10px] font-bold text-purple-700">Conf: {event.confidenceAfter}%</div>
                                      </div>
                                    </div>
                                  )}

                                  {event.recommendationBefore && event.recommendationAfter && (
                                    <div className="grid grid-cols-2 gap-4">
                                      <div className="bg-zinc-50 p-3 rounded border border-zinc-200">
                                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Previous Recommendation</span>
                                        <p className="text-xs text-zinc-700 font-medium">{event.recommendationBefore}</p>
                                      </div>
                                      <div className="bg-zinc-900 p-3 rounded border border-zinc-800 relative">
                                        <div className="absolute -left-3.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full border border-zinc-200 flex items-center justify-center shadow-sm z-10">
                                          <ArrowRight className="w-2 h-2 text-zinc-400" />
                                        </div>
                                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Updated Recommendation</span>
                                        <p className="text-xs text-zinc-100 font-medium">{event.recommendationAfter}</p>
                                      </div>
                                    </div>
                                  )}

                                  {event.decisionWindowChange && (
                                    <div className="bg-amber-50 p-3 rounded border border-amber-200">
                                      <span className="text-[10px] font-bold text-amber-700/70 uppercase tracking-widest flex items-center mb-1">
                                        <Activity className="w-3 h-3 mr-1" /> Decision Window Update
                                      </span>
                                      <p className="text-xs text-amber-900">{event.decisionWindowChange}</p>
                                    </div>
                                  )}

                                  {event.reasoningChangeExplanation && (
                                    <div className="bg-white p-3 rounded border border-zinc-200 mt-2 shadow-sm">
                                      <span className="text-[10px] font-bold text-zinc-900 uppercase tracking-widest block mb-1">Evidence Impact</span>
                                      <p className="text-xs text-zinc-600 leading-relaxed">{event.reasoningChangeExplanation}</p>
                                    </div>
                                  )}

                                  {analyticalMode && event.analyticalDetails && (
                                    <div className="mt-2 p-3 bg-zinc-900 rounded border border-zinc-800 text-zinc-300">
                                      <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-2">Probabilistic Update</span>
                                      <div className="flex items-center space-x-3 text-xs font-mono">
                                        <span>{event.analyticalDetails.prior}</span>
                                        <ArrowRight className="w-3 h-3 text-zinc-600" />
                                        <span className="text-emerald-400 font-semibold">{event.analyticalDetails.posterior}</span>
                                      </div>
                                      {event.analyticalDetails.modelVersion && (
                                        <div className="mt-3 text-[10px] font-mono text-zinc-500">
                                          Model: {event.analyticalDetails.modelVersion}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Decision Boundaries (What would change the decision?) */}
          <section className="bg-zinc-50 p-6 rounded-xl border border-zinc-200 border-dashed mb-10">
            <div className="flex items-center space-x-2 mb-4">
              <GitMerge className="w-4 h-4 text-zinc-500" />
              <h2 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">What would change this decision?</h2>
            </div>
            
            <div className="space-y-3">
              {reasoningState.decisionBoundaries.map((boundary, idx) => (
                <div key={idx} className="flex flex-col md:flex-row md:items-center justify-between p-3 bg-white rounded border border-zinc-200">
                  <div className="text-xs font-medium text-zinc-700 mb-2 md:mb-0">{boundary.condition}</div>
                  <div className="hidden md:block w-8 border-t border-dashed border-zinc-300 mx-4" />
                  <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-900 bg-zinc-100 px-3 py-1.5 rounded text-center shrink-0">
                    {boundary.resultingAction}
                  </div>
                </div>
              ))}
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}
