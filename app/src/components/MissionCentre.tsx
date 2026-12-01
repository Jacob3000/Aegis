import React from 'react';
import { MissionContext } from '../types';
import { 
  Target, 
  ShieldAlert, 
  Scale, 
  Activity, 
  Clock, 
  Users, 
  CheckCircle2,
  AlertOctagon,
  ArrowRight
} from 'lucide-react';

interface MissionCentreProps {
  mission: MissionContext;
}

export function MissionCentre({ mission }: MissionCentreProps) {
  const activeScenario = mission.scenarios.find(s => s.isActive);

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#fafafa]">
      {/* Header Context */}
      <header className="px-12 pt-10 pb-6 border-b border-zinc-200 shrink-0 bg-white shadow-sm z-10">
        <div className="max-w-6xl mx-auto flex items-start justify-between">
          <div>
            <div className="flex items-center space-x-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase mb-4">
              <span>Mission Configuration</span>
              <span>/</span>
              <span>Active</span>
            </div>
            <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight mb-3">
              {mission.name}
            </h1>
            <p className="text-zinc-600 max-w-2xl leading-relaxed">
              {mission.description}
            </p>
          </div>
          
          {activeScenario && (
            <div className="bg-zinc-900 text-white p-4 rounded-lg shadow-sm border border-zinc-800 w-80 shrink-0">
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-2 flex items-center">
                <Activity className="w-3.5 h-3.5 mr-1.5" />
                Current Operating Scenario
              </div>
              <h3 className="font-semibold text-lg mb-2">{activeScenario.name}</h3>
              <p className="text-sm text-zinc-300 leading-relaxed border-t border-zinc-800 pt-3 mt-3">
                {activeScenario.priorityShift}
              </p>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-12 py-10 custom-scrollbar scroll-smooth">
        <div className="max-w-6xl mx-auto grid grid-cols-12 gap-10 pb-20">
          
          {/* Primary Column */}
          <div className="col-span-12 lg:col-span-7 space-y-10">
            
            {/* Non-Negotiables */}
            <section>
              <div className="flex items-center space-x-2 mb-4">
                <AlertOctagon className="w-5 h-5 text-red-600" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Non-Negotiables</h2>
              </div>
              <div className="space-y-4">
                {mission.nonNegotiables.map(nn => (
                  <div key={nn.id} className="bg-white border-2 border-red-100/50 p-6 rounded-xl shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 right-0 px-3 py-1 bg-red-50 text-red-700 text-[10px] font-bold tracking-widest uppercase rounded-bl border-l border-b border-red-100/50">
                      {nn.type}
                    </div>
                    <h3 className="font-semibold text-zinc-900 mb-2">{nn.title}</h3>
                    <p className="text-sm text-zinc-600 leading-relaxed">{nn.description}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Mission Objectives */}
            <section>
              <div className="flex items-center space-x-2 mb-4">
                <Target className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Mission Objectives</h2>
              </div>
              <div className="bg-white border border-zinc-200 rounded-xl shadow-sm overflow-hidden">
                <div className="divide-y divide-zinc-100">
                  {mission.objectives.map(obj => (
                    <div key={obj.id} className="p-6 hover:bg-zinc-50 transition-colors group">
                      <div className="flex items-start justify-between">
                        <div className="pr-8">
                          <div className="flex items-center space-x-3 mb-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              obj.importance === 'Critical' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                              obj.importance === 'High' ? 'bg-zinc-100 text-zinc-800 border border-zinc-200' :
                              'bg-zinc-50 text-zinc-500 border border-zinc-200'
                            }`}>
                              {obj.importance}
                            </span>
                            <h3 className="font-semibold text-zinc-900">{obj.title}</h3>
                          </div>
                          <p className="text-sm text-zinc-600 leading-relaxed mb-4">{obj.description}</p>
                        </div>
                        <div className="shrink-0 text-center bg-zinc-50 border border-zinc-200 rounded-lg p-3 group-hover:bg-white group-hover:border-zinc-300 transition-colors">
                          <div className="text-2xl font-light text-zinc-900">{obj.affectedDecisionsCount}</div>
                          <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mt-1">Affected<br/>Decisions</div>
                        </div>
                      </div>
                      <button className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 flex items-center transition-colors">
                        Review Alignment <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Context Column */}
          <div className="col-span-12 lg:col-span-5 space-y-8">
            
            {/* Trade-offs */}
            <section className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm">
              <div className="flex items-center space-x-2 mb-6">
                <Scale className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Acceptable Trade-offs</h2>
              </div>
              <div className="space-y-6">
                {mission.tradeOffs.map(trade => (
                  <div key={trade.id} className="relative">
                    <div className="flex items-center space-x-4 mb-2">
                      <div className="flex-1 bg-zinc-50 p-3 rounded-lg border border-zinc-100">
                        <div className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest mb-1">We Accept</div>
                        <div className="text-sm font-medium text-zinc-700">{trade.accepted}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-zinc-300 shrink-0" />
                      <div className="flex-1 bg-emerald-50/50 p-3 rounded-lg border border-emerald-100/50">
                        <div className="text-[9px] font-bold text-emerald-600/70 uppercase tracking-widest mb-1">In Exchange For</div>
                        <div className="text-sm font-medium text-emerald-800">{trade.inExchangeFor}</div>
                      </div>
                    </div>
                    <div className="text-xs text-zinc-500 pl-1">{trade.context}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Risk Appetite */}
            <section className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm">
              <div className="flex items-center space-x-2 mb-6">
                <ShieldAlert className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Risk Appetite</h2>
              </div>
              <div className="space-y-4">
                {mission.riskProfiles.map((risk, idx) => (
                  <div key={idx} className="border-b border-zinc-100 last:border-0 pb-4 last:pb-0">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-semibold text-zinc-900">{risk.category}</span>
                      <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border ${
                        risk.tolerance === 'Very Low' ? 'bg-red-50 text-red-700 border-red-200' :
                        risk.tolerance === 'High' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                        'bg-zinc-50 text-zinc-600 border-zinc-200'
                      }`}>
                        {risk.tolerance}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 leading-relaxed">{risk.description}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Resource Constraints */}
            <section className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm">
              <div className="flex items-center space-x-2 mb-6">
                <Users className="w-5 h-5 text-zinc-900" />
                <h2 className="text-sm font-bold text-zinc-900 uppercase tracking-widest">Resource Constraints</h2>
              </div>
              <div className="space-y-4">
                {mission.resourceConstraints.map(rc => (
                  <div key={rc.id} className="bg-zinc-50 rounded-lg p-4 border border-zinc-100">
                    <h3 className="text-sm font-semibold text-zinc-900 mb-1">{rc.resource}</h3>
                    <p className="text-xs text-zinc-700 mb-2">{rc.constraint}</p>
                    <div className="text-[10px] font-medium text-amber-700 bg-amber-50 px-2 py-1 rounded inline-block">
                      Impact: {rc.impact}
                    </div>
                  </div>
                ))}
              </div>
            </section>

          </div>
        </div>
      </div>
    </div>
  );
}
