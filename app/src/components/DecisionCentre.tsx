import React, { useState } from 'react';
import { DecisionObject } from '../types';
import { DecisionCard } from './DecisionCard';
import { Search, Filter, ArrowDownWideNarrow } from 'lucide-react';

interface DecisionCentreProps {
  decisions: DecisionObject[];
  onSelectDecision: (id: string) => void;
}

export function DecisionCentre({ decisions, onSelectDecision }: DecisionCentreProps) {
  const [filter, setFilter] = useState<'All' | 'Act Soon' | 'Review' | 'Watch'>('All');

  const actSoonCount = decisions.filter(d => d.attentionBucket === 'Act Soon').length;
  const reviewCount = decisions.filter(d => d.attentionBucket === 'Review').length;
  const watchCount = decisions.filter(d => d.attentionBucket === 'Watch').length;

  const filteredDecisions = filter === 'All' 
    ? decisions 
    : decisions.filter(d => d.attentionBucket === filter);

  // Sort by bucket priority: Act Soon > Review > Watch, then by window
  const sortedDecisions = [...filteredDecisions].sort((a, b) => {
    const bucketValue = { 'Act Soon': 3, 'Review': 2, 'Watch': 1 };
    if (bucketValue[a.attentionBucket] !== bucketValue[b.attentionBucket]) {
      return bucketValue[b.attentionBucket] - bucketValue[a.attentionBucket];
    }
    return a.decisionWindowHours - b.decisionWindowHours;
  });

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#fafafa]">
      {/* Header */}
      <header className="px-10 pt-12 pb-8 border-b border-zinc-200 bg-white shrink-0">
        <h1 className="text-3xl font-light text-zinc-900 tracking-tight mb-2">Good morning, David.</h1>
        <p className="text-zinc-500 text-lg">
          <span className="font-medium text-zinc-900">{decisions.length} decisions</span> require your attention.
        </p>
        
        {/* Attention Summary Buckets */}
        <div className="flex space-x-4 mt-8">
          <button 
            onClick={() => setFilter(filter === 'Act Soon' ? 'All' : 'Act Soon')}
            className={`flex-1 p-5 rounded-xl border text-left transition-all relative overflow-hidden group ${
              filter === 'Act Soon'
                ? 'border-zinc-400 bg-white shadow-md ring-1 ring-zinc-900' 
                : 'border-zinc-200 bg-zinc-50/60 hover:bg-white hover:border-zinc-300 hover:shadow-sm'
            }`}
          >
            {filter === 'Act Soon' && <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />}
            <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-1 transition-colors group-hover:text-zinc-700">Act Soon</div>
            <div className="text-3xl font-light text-zinc-900">{actSoonCount}</div>
          </button>
          
          <button 
            onClick={() => setFilter(filter === 'Review' ? 'All' : 'Review')}
            className={`flex-1 p-5 rounded-xl border text-left transition-all relative overflow-hidden group ${
              filter === 'Review'
                ? 'border-zinc-400 bg-white shadow-md ring-1 ring-zinc-900' 
                : 'border-zinc-200 bg-zinc-50/60 hover:bg-white hover:border-zinc-300 hover:shadow-sm'
            }`}
          >
            {filter === 'Review' && <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-800" />}
            <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-1 transition-colors group-hover:text-zinc-700">Review</div>
            <div className="text-3xl font-light text-zinc-900">{reviewCount}</div>
          </button>
          
          <button 
            onClick={() => setFilter(filter === 'Watch' ? 'All' : 'Watch')}
            className={`flex-1 p-5 rounded-xl border text-left transition-all relative overflow-hidden group ${
              filter === 'Watch'
                ? 'border-zinc-400 bg-white shadow-md ring-1 ring-zinc-900' 
                : 'border-zinc-200 bg-zinc-50/60 hover:bg-white hover:border-zinc-300 hover:shadow-sm'
            }`}
          >
            {filter === 'Watch' && <div className="absolute top-0 left-0 right-0 h-1 bg-zinc-400" />}
            <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-1 transition-colors group-hover:text-zinc-700">Watch</div>
            <div className="text-3xl font-light text-zinc-900">{watchCount}</div>
          </button>
        </div>
      </header>

      {/* Toolbar */}
      <div className="px-10 py-4 border-b border-zinc-200 bg-white shrink-0 flex items-center justify-between">
        <div className="relative w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input 
            type="text"
            placeholder="Search decisions, assets..."
            className="w-full pl-9 pr-4 py-2 bg-zinc-100 border-transparent rounded text-sm focus:bg-white focus:border-zinc-300 focus:ring-0 outline-none transition-all"
          />
        </div>
        
        <div className="flex items-center space-x-3">
          <button className="flex items-center px-3 py-2 text-sm text-zinc-600 bg-white border border-zinc-200 rounded hover:bg-zinc-50 transition-colors">
            <Filter className="w-4 h-4 mr-2" />
            Filter
          </button>
          <button className="flex items-center px-3 py-2 text-sm text-zinc-600 bg-white border border-zinc-200 rounded hover:bg-zinc-50 transition-colors">
            <ArrowDownWideNarrow className="w-4 h-4 mr-2" />
            Sort: Hybrid Priority
          </button>
        </div>
      </div>

      {/* Decision List */}
      <div className="flex-1 overflow-y-auto p-10">
        <div className="max-w-4xl mx-auto">
          {sortedDecisions.length > 0 ? (
            <div className="space-y-6 pb-20">
              {filter !== 'All' && (
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-medium text-zinc-900">Showing {filter} Decisions</h2>
                  <button onClick={() => setFilter('All')} className="text-xs text-zinc-500 hover:text-zinc-900">
                    Clear filter
                  </button>
                </div>
              )}
              {sortedDecisions.map(decision => (
                <DecisionCard 
                   
                  decision={decision} 
                  onClick={() => onSelectDecision(decision.id)} 
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-20">
              <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center mx-auto mb-4 border border-zinc-200">
                <div className="w-2 h-2 bg-emerald-500 rounded-full" />
              </div>
              <h2 className="text-base font-medium text-zinc-900 mb-2">No decisions require your attention right now.</h2>
              <p className="text-sm text-zinc-500">12 assets are currently being monitored.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
