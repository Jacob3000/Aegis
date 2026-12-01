import React, { useState } from 'react';
import { DecisionObject, UserProfile } from '../types';
import { ConfidenceMeter } from './ConfidenceMeter';
import { 
  AlertTriangle, 
  Clock, 
  ArrowRight, 
  CheckCircle, 
  XCircle, 
  Settings2,
  FileText,
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Search,
  ShieldAlert,
  Database,
  BarChart3,
  Terminal,
  User
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DecisionWorkspaceProps {
  decision: DecisionObject;
  userProfile?: UserProfile;
  onBack: () => void;
  onViewDetails: (view: 'epistemic' | 'reasoning' | 'learning') => void;
}

export function DecisionWorkspace({ decision, userProfile, onBack, onViewDetails }: DecisionWorkspaceProps) {
  const [isDecisionMade, setIsDecisionMade] = useState(false);
  const [showTechnicalAnalysis, setShowTechnicalAnalysis] = useState(
    userProfile?.preferences.technicalDepth === 'Detailed' || userProfile?.preferences.technicalDepth === 'Full Analytical'
  );
  
  // Feedback Capture State
  const [feedbackAction, setFeedbackAction] = useState<'accept' | 'modify' | 'override' | 'request_info' | null>(null);
  const [feedbackCategory, setFeedbackCategory] = useState<string>('');
  const [feedbackText, setFeedbackText] = useState('');

  const handleActionClick = (type: 'accept' | 'modify' | 'override' | 'request_info') => {
    if (type === 'accept') {
      setIsDecisionMade(true);
    } else {
      setFeedbackAction(type);
    }
  };

  const submitFeedback = () => {
    // In a real app, this would dispatch an event to the backend.
    setFeedbackAction(null);
    setIsDecisionMade(true);
  };

  const cancelFeedback = () => {
    setFeedbackAction(null);
    setFeedbackCategory('');
    setFeedbackText('');
  };

  const feedbackCategories = [
    'Additional information',
    'Engineering experience',
    'Operational constraint',
    'Resource availability',
    'Different interpretation of evidence',
    'Different risk assessment',
    'Mission requirement',
    'Organizational policy',
    'Time constraint',
    'Other'
  ];

  // Section components for adaptive ordering
  const RecommendationSection = () => (
    <section key="recommendation">
      <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-3">Recommended Action</div>
      <div className="bg-zinc-900 text-white p-8 rounded-xl shadow-lg border border-zinc-800">
        <div className="flex items-start space-x-5">
          <ArrowRight className="w-8 h-8 text-zinc-400 mt-1 shrink-0" />
          <div>
            <p className="text-2xl font-medium leading-tight mb-6 text-zinc-50">
              {decision.recommendation.action}
            </p>
            <div className="flex items-center space-x-8">
              <div>
                <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">Confidence</div>
                <div className="text-xl font-light text-zinc-100">{decision.recommendation.confidence}%</div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">Urgency</div>
                <div className={`text-sm font-semibold tracking-wide uppercase mt-1.5 ${
                  decision.decisionWindowHours <= 48 ? 'text-amber-400' : 'text-emerald-400'
                }`}>
                  {decision.decisionWindowHours <= 48 ? 'High' : 'Normal'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );

  const ContextSection = () => (
    <section key="context" className="grid grid-cols-2 gap-8">
      <div className="space-y-3">
        <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest flex items-center">
          <Clock className="w-3.5 h-3.5 mr-1.5 text-zinc-400" />
          Why Now?
        </div>
        <div className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm h-full">
          <p className="text-sm text-zinc-700 leading-relaxed">
            {decision.recommendation.whyNow}
          </p>
        </div>
      </div>
      
      <div className="space-y-3">
        <div className="text-[10px] font-bold text-red-400/80 uppercase tracking-widest flex items-center">
          <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
          If You Wait
        </div>
        <div className="bg-red-50/40 p-6 rounded-xl border border-red-100 h-full">
          <p className="text-sm text-red-900/80 leading-relaxed mb-4">
            {decision.recommendation.consequenceOfInaction}
          </p>
          <div className="text-xs text-red-800/60 bg-red-100/50 p-3 rounded border border-red-100">
            <span className="font-semibold">Uncertainty Note:</span> Exact failure timing remains uncertain because current physical condition has not been directly observed.
          </div>
        </div>
      </div>
    </section>
  );

  const OptionsSection = () => (
    <section key="options" className="space-y-4">
      <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Decision Options</div>
      <div className="space-y-3">
        <div className="p-5 bg-white border-2 border-zinc-900 rounded-xl shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 px-3 py-1 bg-zinc-900 text-white text-[10px] font-bold tracking-widest uppercase rounded-bl">Recommended</div>
          <h3 className="font-semibold text-zinc-900 mb-1">Inspect within {decision.decisionWindowHours} hours</h3>
          <p className="text-sm text-zinc-600">Proceed with the primary recommendation to obtain direct visual confirmation.</p>
        </div>
        
        {decision.alternatives.map((alt) => (
          <div key={alt.id} className="p-5 bg-white border border-zinc-200 rounded-xl shadow-sm flex items-start justify-between">
            <div className="max-w-xl pr-8">
              <div className="flex items-center space-x-3 mb-1">
                <span className="text-[10px] font-bold tracking-widest uppercase text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded">Alternative</span>
                <h3 className="font-semibold text-zinc-900">{alt.title}</h3>
              </div>
              <p className="text-sm text-zinc-600 mb-4 mt-2">{alt.description}</p>
              <div className="flex flex-wrap gap-2">
                {alt.tradeOffs.map((tradeoff, idx) => (
                  <span key={idx} className="inline-flex items-center px-2 py-1 rounded bg-zinc-50 text-xs text-zinc-600 border border-zinc-200">
                    {tradeoff}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col space-y-3 ml-4 shrink-0 bg-zinc-50 p-4 rounded-lg border border-zinc-100 min-w-[140px]">
              <div>
                <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-0.5">Risk</div>
                <div className={`text-sm font-semibold ${
                  alt.riskProfile === 'High' ? 'text-red-600' : 
                  alt.riskProfile === 'Medium' ? 'text-amber-600' : 'text-emerald-600'
                }`}>{alt.riskProfile}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-0.5">Cost Impact</div>
                <div className="text-sm font-semibold text-zinc-900">{alt.costImpact}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  const ConfidenceSection = () => (
    <section key="confidence" className="bg-white p-8 rounded-xl border border-zinc-200 shadow-sm space-y-8">
      <div>
        <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-4">Decision Confidence</div>
        <ConfidenceMeter confidence={decision.recommendation.confidence} />
      </div>
      
      <div className="pt-6 border-t border-zinc-100 grid grid-cols-2 gap-8">
        <div>
          <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-3 flex items-center">
            <ShieldAlert className="w-3.5 h-3.5 mr-1.5 text-zinc-400" />
            Why Confidence Is Not Higher
          </div>
          <ul className="space-y-2">
            {decision.recommendation.uncertaintyDrivers.map((driver, idx) => (
              <li key={idx} className="text-sm text-zinc-700 flex items-start">
                <span className="w-1 h-1 rounded-full bg-zinc-400 mt-2 mr-2.5 shrink-0" />
                <span className="leading-relaxed">{driver}</span>
              </li>
            ))}
          </ul>
        </div>
        
        {decision.informationGaps.length > 0 && (
          <div className="bg-amber-50/50 p-4 rounded-lg border border-amber-100/50">
            <div className="text-[10px] font-bold tracking-widest text-amber-700 uppercase mb-3 flex items-center">
              <Search className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
              What Would Increase Confidence?
            </div>
            <div className="text-sm text-amber-900 font-medium mb-1">
              {decision.informationGaps[0].description}
            </div>
            <div className="text-xs text-amber-700/80 mb-3">
              {decision.informationGaps[0].valueReasoning}
            </div>
            <div className="inline-flex items-center space-x-1.5 bg-white border border-amber-200 px-2.5 py-1 rounded">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Expected Value:</span>
              <span className="text-xs font-bold text-emerald-600">+{decision.informationGaps[0].expectedValue}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );

  const EvidenceSection = () => (
    <section key="evidence" className="space-y-4">
      <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest flex justify-between items-center">
        <span>Decision-Relevant Evidence</span>
        {userProfile?.preferences.technicalDepth !== 'Essential' && (
          <span className="text-[9px] text-zinc-400 bg-zinc-100 px-1.5 py-0.5 rounded border border-zinc-200">
            {userProfile?.preferences.technicalDepth} Detail
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {decision.evidence.map(ev => (
          <div key={ev.id} className="p-5 bg-white border border-zinc-200 rounded-xl shadow-sm flex flex-col h-full">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-zinc-50 rounded border border-zinc-100">
                  <Database className="w-3.5 h-3.5 text-zinc-500" />
                </div>
                <h3 className="font-semibold text-zinc-900 text-sm">{ev.title}</h3>
              </div>
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed mb-4 flex-1">{ev.description}</p>
            
            <div className="flex items-center justify-between pt-3 border-t border-zinc-100 mt-auto">
              <span className="text-xs font-mono text-zinc-400">
                {new Date(ev.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </span>
              <span className={`text-xs font-medium px-2 py-1 rounded bg-zinc-50 ${
                ev.impactOnConfidence === 'Positive' ? 'text-emerald-700 border border-emerald-100' :
                ev.impactOnConfidence === 'Negative' ? 'text-red-700 border border-red-100' : 'text-zinc-600 border border-zinc-200'
              }`}>
                {ev.impactOnConfidence === 'Positive' ? 'Supports Recommendation' : 
                 ev.impactOnConfidence === 'Negative' ? 'Challenges Recommendation' : 'Contextual'}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-2">
        <button 
          onClick={() => onViewDetails('epistemic')}
          className="w-full flex items-center justify-center px-4 py-3 bg-zinc-50 text-zinc-900 border border-zinc-200 rounded text-sm font-medium hover:bg-zinc-100 transition-colors"
        >
          Explore Epistemic State & Detailed Evidence
        </button>
      </div>
    </section>
  );

  const getOrderedSections = () => {
    const style = userProfile?.preferences.informationStyle || 'Action-First';
    switch (style) {
      case 'Evidence-First':
        return [EvidenceSection(), ConfidenceSection(), RecommendationSection(), ContextSection(), OptionsSection()];
      case 'Risk-First':
        return [ContextSection(), OptionsSection(), RecommendationSection(), EvidenceSection(), ConfidenceSection()];
      case 'Balanced':
        return [RecommendationSection(), EvidenceSection(), ContextSection(), ConfidenceSection(), OptionsSection()];
      case 'Action-First':
      default:
        return [RecommendationSection(), ContextSection(), OptionsSection(), ConfidenceSection(), EvidenceSection()];
    }
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#fafafa]">
      {/* Top Nav / Back */}
      <div className="px-12 py-5 border-b border-zinc-200 shrink-0 bg-white flex items-center justify-between shadow-sm z-10">
        <button 
          onClick={onBack}
          className="flex items-center text-sm font-medium text-zinc-500 hover:text-zinc-900 transition-colors group"
        >
          <ArrowLeft className="w-4 h-4 mr-2 group-hover:-translate-x-0.5 transition-transform" />
          Back to Decision Centre
        </button>
        <div className="flex items-center space-x-3">
          {userProfile && userProfile.preferences.adaptivePresentation && (
             <div className="flex items-center space-x-2 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-100">
               <Activity className="w-3.5 h-3.5" />
               <span>Adapted to {userProfile.preferences.informationStyle.replace('-', ' ')}</span>
             </div>
          )}
          {(decision.state as string) === 'Historical' && (
            <span className="px-2 py-1 bg-zinc-100 text-zinc-600 text-xs font-bold uppercase tracking-wider rounded border border-zinc-200">
              Historical Record
            </span>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto relative custom-scrollbar scroll-smooth pb-56">
        
        {/* 1. Decision Header */}
        <header className="px-12 pt-10 pb-6">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center space-x-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase mb-4">
              <span className="text-zinc-900">{decision.asset}</span>
              <span>/</span>
              <span>{decision.missionContext}</span>
            </div>
            
            <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight mb-8">
              {decision.title}
            </h1>
            
            <div className="flex flex-wrap gap-4 items-center">
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-zinc-100 rounded text-xs font-bold uppercase tracking-widest text-zinc-600 border border-zinc-200">
                {decision.state}
              </div>
              
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-zinc-50 rounded text-xs font-medium text-zinc-700 border border-zinc-200">
                <span className="text-zinc-500">Priority:</span>
                <span className={`font-bold uppercase tracking-wider ${
                  decision.priority === 'Critical' ? 'text-amber-700' : 'text-zinc-900'
                }`}>{decision.priority}</span>
              </div>
              
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-zinc-50 rounded text-xs font-medium text-zinc-700 border border-zinc-200">
                <span className="text-zinc-500">Decision Window:</span>
                <span className={`font-bold flex items-center ${decision.decisionWindowHours <= 48 ? 'text-amber-700' : 'text-zinc-900'}`}>
                  <Clock className="w-3.5 h-3.5 mr-1.5 opacity-70" />
                  {decision.decisionWindowHours} hours
                </span>
              </div>
            </div>
          </div>
        </header>

        <div className="max-w-4xl mx-auto px-12 space-y-12 pb-20">
          
          {/* Dynamically Ordered Sections */}
          {getOrderedSections()}

          {/* 10. Reasoning Timeline Access */}
          <section className="space-y-4">
            <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Reasoning Evolution</div>
            <div className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-zinc-900 text-sm mb-1">Reasoning Timeline & Belief Evolution</h3>
                <p className="text-sm text-zinc-600">Explore how Aegis's understanding evolved from initial observation to the current recommendation.</p>
              </div>
              <button 
                onClick={() => onViewDetails('reasoning')}
                className="ml-4 shrink-0 flex items-center justify-center px-4 py-2.5 bg-zinc-900 text-white rounded text-sm font-medium hover:bg-zinc-800 transition-colors"
              >
                Explore Timeline
              </button>
            </div>
          </section>

          {/* Historical Learning Prompt */}
          {(decision.state as string) === 'Historical' && decision.review && (
             <section className="space-y-4 bg-emerald-50/50 p-6 rounded-xl border border-emerald-100 mt-8">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Historical Review Available</div>
                  <h3 className="font-semibold text-emerald-900 text-sm mb-1">Human-AI Decision Loop Complete</h3>
                  <p className="text-sm text-emerald-800/80 max-w-xl">
                    This decision has been evaluated post-execution. Aegis has generated a learning candidate based on the actual outcome and the engineer's feedback.
                  </p>
                </div>
                <button 
                  onClick={() => onViewDetails('learning')}
                  className="ml-4 shrink-0 flex items-center justify-center px-5 py-2.5 bg-emerald-600 text-white rounded text-sm font-medium hover:bg-emerald-700 transition-colors shadow-sm"
                >
                  View Learning Record
                </button>
              </div>
            </section>
          )}

          {/* 11. Technical Analysis (Toggleable) */}
          {decision.technicalAnalysis && (
            <section className="border border-zinc-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <button 
                onClick={() => setShowTechnicalAnalysis(!showTechnicalAnalysis)}
                className="w-full flex items-center justify-between p-5 bg-zinc-50/50 hover:bg-zinc-50 transition-colors"
              >
                <div className="flex items-center space-x-3 text-zinc-700">
                  <Terminal className="w-4 h-4" />
                  <span className="text-sm font-bold tracking-wide uppercase">Technical Analysis</span>
                </div>
                {showTechnicalAnalysis ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
              </button>
              
              <AnimatePresence>
                {showTechnicalAnalysis && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-t border-zinc-200"
                  >
                    <div className="p-6">
                      <div className="bg-zinc-900 text-zinc-300 font-mono text-xs p-6 rounded-lg whitespace-pre-wrap leading-relaxed shadow-inner">
                        {decision.technicalAnalysis}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}
        </div>
      </div>

      {/* 12. Engineer Decision (Sticky Footer) */}
      {(decision.state as string) !== 'Historical' && (
        <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-zinc-200 shadow-[0_-20px_40px_-15px_rgba(0,0,0,0.05)] z-20">
          
          <AnimatePresence>
            {feedbackAction && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="border-b border-zinc-200 bg-zinc-50 px-12 py-6 overflow-hidden"
              >
                <div className="max-w-4xl mx-auto">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-900 flex items-center">
                      <span className="uppercase tracking-widest text-[10px] font-bold text-zinc-500 mr-2 border border-zinc-200 px-1.5 py-0.5 rounded bg-white">
                        {feedbackAction.replace('_', ' ')}
                      </span>
                      What influenced your decision?
                    </h3>
                    <button onClick={cancelFeedback} className="text-zinc-400 hover:text-zinc-600">
                      <XCircle className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                    {feedbackCategories.map(cat => (
                      <button
                        key={cat}
                        onClick={() => setFeedbackCategory(cat)}
                        className={`text-xs font-medium px-3 py-2 rounded border text-left transition-colors ${
                          feedbackCategory === cat 
                            ? 'bg-zinc-900 text-white border-zinc-900' 
                            : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="mb-4">
                    <label className="block text-xs font-semibold text-zinc-700 mb-2">Add context (optional)</label>
                    <textarea 
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Explain your reasoning here. Aegis uses this to learn from human expertise..."
                      className="w-full bg-white border border-zinc-200 rounded-lg p-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent min-h-[100px] resize-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button 
                      onClick={submitFeedback}
                      disabled={!feedbackCategory}
                      className="px-6 py-2.5 bg-zinc-900 text-white rounded-lg text-sm font-medium hover:bg-zinc-800 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Submit Decision
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!isDecisionMade && !feedbackAction ? (
            <div className="py-5 px-12">
              <div className="max-w-4xl mx-auto flex items-center justify-between">
                <div className="text-sm text-zinc-600 max-w-sm">
                  <span className="font-semibold text-zinc-900">Engineer accountability:</span> You are responsible for the final decision.
                </div>
                <div className="flex items-center space-x-3">
                  <button 
                    onClick={() => handleActionClick('request_info')}
                    className="px-5 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors border border-transparent hover:border-zinc-200"
                  >
                    Request More Information
                  </button>
                  
                  <div className="w-px h-6 bg-zinc-200 mx-1" />
                  
                  <button 
                    onClick={() => handleActionClick('override')}
                    className="px-5 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors border border-zinc-200 shadow-sm"
                  >
                    Override
                  </button>
                  <button 
                    onClick={() => handleActionClick('modify')}
                    className="px-5 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors border border-zinc-200 shadow-sm"
                  >
                    Modify
                  </button>
                  <button 
                    onClick={() => handleActionClick('accept')}
                    className="px-6 py-2.5 bg-zinc-900 text-white rounded-lg text-sm font-medium hover:bg-zinc-800 transition-all shadow-md focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-2 flex items-center"
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Accept Recommendation
                  </button>
                </div>
              </div>
            </div>
          ) : isDecisionMade ? (
            <div className="p-6 bg-emerald-50 border-t border-emerald-200 z-20">
              <div className="max-w-4xl mx-auto flex items-center justify-between text-emerald-800">
                <div className="flex items-center space-x-3">
                  <CheckCircle className="w-5 h-5" />
                  <div>
                    <p className="font-medium text-sm">Decision Recorded</p>
                    <p className="text-xs text-emerald-700/80 mt-0.5">Your action has been logged to the asset lifecycle record and scheduled for execution.</p>
                  </div>
                </div>
                <button 
                    onClick={() => setIsDecisionMade(false)}
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-widest text-emerald-700 hover:bg-emerald-100/50 rounded transition-colors"
                >
                  Undo
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

