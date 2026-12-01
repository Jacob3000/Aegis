import React, { useState } from 'react';
import { DecisionObject } from '../types';
import { Search, Filter, ArrowRight, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface DecisionsListProps {
  decisions: DecisionObject[];
  onSelectDecision: (id: string) => void;
}

export function DecisionsList({ decisions, onSelectDecision }: DecisionsListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  
  const filteredDecisions = decisions.filter(d => 
    d.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    d.asset.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#fafafa]">
      {/* Header */}
      <header className="px-12 pt-10 pb-6 border-b border-zinc-200 shrink-0 bg-white shadow-sm z-10">
        <div className="max-w-6xl mx-auto flex items-end justify-between">
          <div>
            <div className="flex items-center space-x-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase mb-4">
              <span>Decision Registry</span>
              <span>/</span>
              <span>All Historical & Active</span>
            </div>
            <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight">
              Decisions
            </h1>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                placeholder="Search decisions..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 border border-zinc-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 w-64 bg-zinc-50"
              />
            </div>
            <button className="flex items-center px-4 py-2 border border-zinc-200 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors bg-white">
              <Filter className="w-4 h-4 mr-2 text-zinc-500" />
              Filter
            </button>
          </div>
        </div>
      </header>

      {/* Main List */}
      <div className="flex-1 overflow-y-auto px-12 py-10 custom-scrollbar scroll-smooth">
        <div className="max-w-6xl mx-auto">
          
          <div className="bg-white border border-zinc-200 rounded-xl shadow-sm overflow-hidden">
            <div className="grid grid-cols-12 gap-4 p-4 border-b border-zinc-200 bg-zinc-50 text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
              <div className="col-span-4 pl-4">Title & Asset</div>
              <div className="col-span-3">Mission Context</div>
              <div className="col-span-2">State</div>
              <div className="col-span-2">Priority</div>
              <div className="col-span-1 text-right pr-4">Action</div>
            </div>
            
            <div className="divide-y divide-zinc-100">
              {filteredDecisions.map(decision => (
                <div 
                  key={decision.id} 
                  className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-zinc-50 transition-colors group cursor-pointer"
                  onClick={() => onSelectDecision(decision.id)}
                >
                  <div className="col-span-4 pl-4">
                    <h3 className="font-semibold text-zinc-900 text-sm mb-0.5 group-hover:text-zinc-700 transition-colors">{decision.title}</h3>
                    <p className="text-xs text-zinc-500">{decision.asset}</p>
                  </div>
                  
                  <div className="col-span-3">
                    <span className="text-sm text-zinc-600 line-clamp-1">{decision.missionContext}</span>
                  </div>
                  
                  <div className="col-span-2">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-zinc-100 text-zinc-600 border border-zinc-200">
                      {decision.state}
                    </span>
                  </div>
                  
                  <div className="col-span-2">
                    <span className={`text-xs font-semibold uppercase tracking-wider flex items-center ${
                      decision.priority === 'Critical' ? 'text-amber-700' :
                      decision.priority === 'High' ? 'text-amber-600' :
                      decision.priority === 'Medium' ? 'text-emerald-700' : 'text-zinc-600'
                    }`}>
                      {decision.priority === 'Critical' ? <AlertTriangle className="w-3.5 h-3.5 mr-1.5" /> : 
                       decision.priority === 'Medium' ? <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> :
                       <Clock className="w-3.5 h-3.5 mr-1.5" />}
                      {decision.priority}
                    </span>
                  </div>
                  
                  <div className="col-span-1 text-right pr-4">
                    <button className="text-zinc-400 group-hover:text-zinc-900 transition-colors p-2 hover:bg-zinc-200/50 rounded-lg">
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            
            {filteredDecisions.length === 0 && (
              <div className="p-12 text-center">
                <div className="text-zinc-400 mb-2">No decisions found</div>
                <p className="text-sm text-zinc-500">Try adjusting your search criteria</p>
              </div>
            )}
          </div>
          
        </div>
      </div>
    </div>
  );
}
