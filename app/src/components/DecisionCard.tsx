import React from 'react';
import { DecisionObject } from '../types';
import { Clock, ArrowUpRight, ArrowDownRight, Minus, AlertCircle, Info } from 'lucide-react';
import { ConfidenceMeter } from './ConfidenceMeter';

interface DecisionCardProps {
  decision: DecisionObject;
  onClick: () => void;
}

export function DecisionCard({ decision, onClick }: DecisionCardProps) {
  const getWindowLabel = (hours: number) => {
    if (hours < 24) return `${hours} hours`;
    const days = Math.floor(hours / 24);
    return `${days} day${days > 1 ? 's' : ''}`;
  };

  const getTrendIcon = (trend: 'up' | 'down' | 'flat') => {
    switch (trend) {
      case 'up': return <ArrowUpRight className="w-3 h-3 ml-1" />;
      case 'down': return <ArrowDownRight className="w-3 h-3 ml-1" />;
      case 'flat': return <Minus className="w-3 h-3 ml-1" />;
    }
  };

  const isUrgent = decision.attentionBucket === 'Act Soon' && decision.missionImpact === 'Critical';

  return (
    <div 
      onClick={onClick}
      className={`group relative bg-white border rounded-lg p-6 cursor-pointer transition-all hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:border-zinc-300 ${
        isUrgent ? 'border-amber-200 shadow-[0_0_0_1px_rgba(251,191,36,0.2)]' : 'border-zinc-200'
      }`}
    >
      {/* Header Row */}
      <div className="flex justify-between items-start mb-4">
        <div className="flex items-center space-x-2 text-xs font-medium text-zinc-500">
          <span className="text-zinc-900">{decision.asset}</span>
          <span>·</span>
          <span>{decision.state}</span>
        </div>
        {decision.isUpdated && (
          <div className="flex items-center space-x-1.5 bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded text-xs font-semibold">
            <Info className="w-3 h-3" />
            <span>Recommendation Updated</span>
          </div>
        )}
      </div>

      {/* Main Title & Action */}
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-zinc-900 mb-4">{decision.title}</h3>
        
        <div className="bg-zinc-50 border border-zinc-200 rounded p-4">
          <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-2">Recommended Action</div>
          <p className="text-sm font-medium text-zinc-900 leading-relaxed">
            {decision.recommendation.action}
          </p>
        </div>
        
        {decision.isUpdated && decision.updateReason && (
          <div className="mt-3 text-xs text-zinc-600 bg-zinc-50/50 p-2.5 rounded border border-zinc-100">
            <span className="font-semibold text-zinc-900">Change context:</span> {decision.updateReason}
          </div>
        )}
      </div>

      {/* Core Metrics Grid */}
      <div className="grid grid-cols-3 gap-6 mb-6">
        <div>
          <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-2">Confidence</div>
          <div className="flex items-baseline space-x-2">
            <span className="text-lg font-light text-zinc-900">{decision.recommendation.confidence}%</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-2">Decision Window</div>
          <div className={`flex items-center text-sm font-medium ${decision.decisionWindowHours <= 48 ? 'text-amber-700' : 'text-zinc-900'}`}>
            <Clock className="w-4 h-4 mr-1.5 opacity-70" />
            {getWindowLabel(decision.decisionWindowHours)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-2">Mission Impact</div>
          <div className="text-sm font-medium text-zinc-900">
            {decision.missionImpact}
          </div>
        </div>
      </div>

      {/* Context & Drivers */}
      <div className="pt-5 border-t border-zinc-100 flex items-end justify-between">
        <div className="space-y-4 flex-1 pr-6">
          <div>
            <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-1.5">Why It Requires Attention</div>
            <p className="text-sm text-zinc-600 leading-relaxed">{decision.whyRequiresAttention}</p>
          </div>
          
          <div>
            <div className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase mb-2">Priority Drivers</div>
            <div className="flex flex-wrap gap-2">
              {decision.priorityDrivers.map((driver, idx) => (
                <span key={idx} className="inline-flex items-center px-2 py-1 bg-zinc-100 text-zinc-700 text-xs rounded-md font-medium border border-zinc-200/60">
                  {driver.name}
                  {getTrendIcon(driver.trend)}
                </span>
              ))}
            </div>
          </div>
        </div>
        
        {/* Review Affordance */}
        <div className="shrink-0">
          <button 
            className="bg-zinc-900 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-zinc-800 transition-all shadow-sm flex items-center group-hover:shadow-md focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:ring-offset-2"
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
          >
            Review Decision
            <ArrowUpRight className="w-4 h-4 ml-2 opacity-70 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </button>
        </div>
      </div>
    </div>
  );
}
