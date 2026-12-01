import React from 'react';
import { DecisionObject } from '../types';
import { AlertCircle, Clock, CheckCircle2, Activity } from 'lucide-react';

interface SidebarProps {
  decisions: DecisionObject[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function Sidebar({ decisions, selectedId, onSelect }: SidebarProps) {
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'Critical': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'High': return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'Medium': return 'text-zinc-600 bg-zinc-50 border-zinc-200';
      case 'Low': return 'text-zinc-500 bg-zinc-50 border-zinc-100';
      default: return 'text-zinc-500 bg-zinc-50 border-zinc-200';
    }
  };

  const getStateIcon = (state: string) => {
    switch (state) {
      case 'Awaiting Decision': return <AlertCircle className="w-4 h-4 text-amber-600" />;
      case 'Under Investigation': return <Activity className="w-4 h-4 text-zinc-500" />;
      case 'Executed': return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
      default: return <Clock className="w-4 h-4 text-zinc-400" />;
    }
  };

  return (
    <div className="w-80 h-screen border-r border-zinc-200 bg-zinc-50/50 flex flex-col flex-shrink-0">
      <div className="p-4 border-b border-zinc-200">
        <h2 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase mb-4">Aegis Intelligence</h2>
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-full bg-zinc-800 text-zinc-100 flex items-center justify-center font-medium text-sm">
            DO
          </div>
          <div>
            <div className="text-sm font-medium text-zinc-900">David Okoye</div>
            <div className="text-xs text-zinc-500">Snr. Maintenance Engineer</div>
          </div>
        </div>
      </div>
      
      <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-100/50">
        <span className="text-xs font-medium text-zinc-600">Decision Inbox</span>
        <span className="text-xs text-zinc-400">{decisions.length} Active</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {decisions.map((dec) => (
          <button
            key={dec.id}
            onClick={() => onSelect(dec.id)}
            className={`w-full text-left p-4 border-b border-zinc-200 transition-colors hover:bg-zinc-100 ${
              selectedId === dec.id ? 'bg-white shadow-[inset_4px_0_0_0_#18181b]' : ''
            }`}
          >
            <div className="flex justify-between items-start mb-2">
              <span className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border ${getPriorityColor(dec.priority)}`}>
                {dec.priority}
              </span>
              <div className="flex items-center text-xs text-zinc-500 space-x-1">
                <Clock className="w-3 h-3" />
                <span>{dec.decisionWindowHours}h window</span>
              </div>
            </div>
            
            <h3 className="text-sm font-medium text-zinc-900 mb-1 leading-tight line-clamp-2">
              {dec.title}
            </h3>
            <p className="text-xs text-zinc-500 mb-3 truncate">
              {dec.asset}
            </p>
            
            <div className="flex items-center space-x-1.5 bg-zinc-100 px-2 py-1 rounded text-xs font-medium text-zinc-700 w-fit">
              {getStateIcon(dec.state)}
              <span>{dec.state}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
