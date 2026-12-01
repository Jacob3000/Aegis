import React from 'react';
import { DecisionObject } from '../types';
import { 
  ArrowRight,
  UserCircle2,
  CheckCircle,
  AlertTriangle,
  Lightbulb,
  ShieldCheck,
  TrendingUp,
  Activity,
  GitPullRequestDraft,
  Search,
  Database
} from 'lucide-react';

interface LearningWorkspaceProps {
  decision: DecisionObject;
  onBack: () => void;
}

export function LearningWorkspace({ decision, onBack }: LearningWorkspaceProps) {
  const { engineerFeedback, outcome, review } = decision;

  if (!engineerFeedback || !outcome || !review) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#fafafa]">
        <p className="text-zinc-500">No learning record available for this decision.</p>
        <button onClick={onBack} className="mt-4 text-sm font-medium text-zinc-900 hover:underline">Go Back</button>
      </div>
    );
  }

  const { learningCandidate } = review;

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
          </div>
          <div className="flex items-center space-x-2 text-xs font-bold tracking-widest text-zinc-400 uppercase mb-2">
            <span>Human-AI Loop</span>
            <span>/</span>
            <span>Decision Review & Learning</span>
          </div>
          <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight">
            Learning Record
          </h1>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-12 py-10 custom-scrollbar pb-32">
        <div className="max-w-4xl mx-auto space-y-12">

          {/* 1. Decision & Feedback */}
          <section className="space-y-4">
            <div className="flex items-center space-x-2 mb-2">
              <UserCircle2 className="w-4 h-4 text-zinc-400" />
              <h2 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Engineer Decision</h2>
            </div>
            
            <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-6">
                <div>
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-2">Aegis Recommendation</span>
                  <div className="p-3 bg-zinc-50 rounded border border-zinc-100 text-sm font-medium text-zinc-700">
                    {decision.recommendation.action}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest block mb-2">Engineer Action: {engineerFeedback.action}</span>
                  <div className="p-3 bg-emerald-50/50 rounded border border-emerald-100 text-sm font-medium text-emerald-900">
                    Engineer overrode the system recommendation.
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-zinc-100">
                <div className="flex items-start justify-between mb-2">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Engineer Context & Reasoning</span>
                  <span className="text-xs font-medium text-zinc-500 flex items-center">
                    <UserCircle2 className="w-3.5 h-3.5 mr-1" /> {engineerFeedback.engineerName}
                  </span>
                </div>
                <div className="bg-zinc-50 p-4 rounded-lg border border-zinc-200">
                  <span className="inline-block px-2 py-1 bg-white border border-zinc-200 text-[10px] font-bold uppercase tracking-widest text-zinc-500 rounded mb-3">
                    {engineerFeedback.reasonCategory}
                  </span>
                  <p className="text-sm text-zinc-700 leading-relaxed italic">
                    "{engineerFeedback.reasonText}"
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Outcome & Review */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div className="flex items-center space-x-2 mb-2">
                <Activity className="w-4 h-4 text-zinc-400" />
                <h2 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Actual Outcome</h2>
              </div>
              <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-6 h-full">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Status</span>
                  <span className="px-2 py-1 bg-zinc-100 text-zinc-700 text-xs font-bold uppercase tracking-wider rounded">
                    {outcome.status}
                  </span>
                </div>
                <p className="text-sm text-zinc-700 leading-relaxed mb-4">{outcome.description}</p>
                {outcome.actualCondition && (
                  <div className="p-3 bg-zinc-50 rounded border border-zinc-100">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Confirmed Condition</span>
                    <span className="text-xs text-zinc-900 font-medium">{outcome.actualCondition}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center space-x-2 mb-2">
                <ShieldCheck className="w-4 h-4 text-zinc-400" />
                <h2 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Decision Evaluation</h2>
              </div>
              <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-6 h-full">
                 <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Decision Quality</span>
                    <span className="text-sm font-semibold text-emerald-600">{review.decisionQuality}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Outcome Quality</span>
                    <span className="text-sm font-semibold text-zinc-900">{review.outcomeQuality}</span>
                  </div>
                </div>
                <div className="p-4 bg-zinc-900 rounded-lg shadow-inner mt-4 text-zinc-300 text-sm leading-relaxed">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-2">Aegis Assessment</span>
                  {review.evaluation}
                </div>
              </div>
            </div>
          </section>

          {/* 3. Learning Candidate */}
          {learningCandidate && (
            <section className="space-y-4">
              <div className="flex items-center space-x-2 mb-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <h2 className="text-[10px] font-bold text-amber-600 uppercase tracking-widest">System Learning Candidate</h2>
              </div>
              
              <div className="bg-amber-50/30 rounded-xl border border-amber-200/60 shadow-sm p-8 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4">
                  <span className={`px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                    learningCandidate.status === 'Needs Validation' ? 'bg-amber-100 text-amber-800 border-amber-200' :
                    learningCandidate.status === 'Validated' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' :
                    'bg-zinc-100 text-zinc-800 border-zinc-200'
                  }`}>
                    {learningCandidate.status}
                  </span>
                </div>

                <div className="max-w-2xl">
                  <div className="flex items-center space-x-2 mb-4">
                    <span className="px-2 py-0.5 bg-amber-100/50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase tracking-widest rounded">
                      Level: {learningCandidate.level}
                    </span>
                    {learningCandidate.disagreementIdentified && (
                      <span className="px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold uppercase tracking-widest rounded flex items-center">
                        <GitPullRequestDraft className="w-3 h-3 mr-1" />
                        Human-AI Disagreement
                      </span>
                    )}
                  </div>
                  
                  <h3 className="text-lg font-semibold text-amber-900 mb-2">{learningCandidate.title}</h3>
                  <p className="text-sm text-amber-900/80 leading-relaxed mb-6">
                    {learningCandidate.description}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    <div className="bg-white p-4 rounded-lg border border-amber-100">
                      <span className="text-[10px] font-bold text-amber-600 uppercase tracking-widest block mb-2 flex items-center">
                        <TrendingUp className="w-3 h-3 mr-1" /> Potential Explanation
                      </span>
                      <p className="text-xs text-zinc-700 leading-relaxed">
                        {learningCandidate.potentialExplanation}
                      </p>
                    </div>
                    <div className="bg-white p-4 rounded-lg border border-amber-100">
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-[10px] font-bold text-amber-600 uppercase tracking-widest flex items-center">
                          <Database className="w-3 h-3 mr-1" /> Validation Base
                        </span>
                        <span className="text-[10px] font-bold text-zinc-500 uppercase">
                          Strength: <span className="text-zinc-900">{learningCandidate.evidenceStrength}</span>
                        </span>
                      </div>
                      <div className="flex items-baseline space-x-2 mb-2">
                        <span className="text-xl font-bold text-zinc-900">{learningCandidate.supportingCases}</span>
                        <span className="text-xs text-zinc-500 font-medium">Supporting Historical Cases</span>
                      </div>
                      <p className="text-xs text-zinc-600 leading-relaxed">
                        {learningCandidate.validationDetails}
                      </p>
                    </div>
                  </div>

                  {learningCandidate.beforeState && learningCandidate.afterState && (
                    <div className="bg-white p-5 rounded-lg border border-zinc-200">
                      <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-4">Proposed Reasoning Update</h4>
                      <div className="flex flex-col md:flex-row md:items-center justify-between">
                        <div className="flex-1">
                          <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-1">Before Learning</span>
                          <span className="text-sm font-medium text-zinc-700">{learningCandidate.beforeState}</span>
                        </div>
                        <div className="py-2 md:py-0 md:px-6 flex justify-center">
                          <ArrowRight className="w-5 h-5 text-zinc-300" />
                        </div>
                        <div className="flex-1">
                          <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest block mb-1">After Validation</span>
                          <span className="text-sm font-semibold text-emerald-700">{learningCandidate.afterState}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-8 flex justify-end">
                    <button className="px-5 py-2.5 bg-amber-600 text-white rounded text-sm font-medium hover:bg-amber-700 transition-colors shadow-sm flex items-center">
                      <Search className="w-4 h-4 mr-2" />
                      Investigate Pattern
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

        </div>
      </div>
    </div>
  );
}
