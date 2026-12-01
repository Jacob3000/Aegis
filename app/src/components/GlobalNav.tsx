import React, { useState } from 'react';
import { BarChart3, FlaskConical, Beaker, 
  Inbox, 
  ListTodo, 
  Cpu, 
  Target, 
  BookOpen, 
  Settings,
  ChevronRight,
  ChevronLeft,
  User,
  Building2,
  LogOut
} from 'lucide-react';

import { AuthState, UserProfile } from '../types';

export interface GlobalNavProps {
  activeView: 'centre' | 'workspace' | 'mission' | 'decisions' | 'assets' | 'onboarding' | 'sandbox' | 'experiments' | 'research';
  onViewChange: (view: 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments' | 'research') => void;
  onOpenProfile?: () => void;
  onSignOut?: () => void;
  authState?: AuthState;
  userProfile?: UserProfile | null;
}

export function GlobalNav({ activeView, onViewChange, onOpenProfile, onSignOut, authState, userProfile }: GlobalNavProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const navItems = [
    { id: 'centre', icon: Inbox, label: 'Decision Centre', active: activeView === 'centre' || activeView === 'workspace' },
    { id: 'decisions', icon: ListTodo, label: 'Decisions', active: activeView === 'decisions' },
    { id: 'assets', icon: Cpu, label: 'Asset Explorer', active: activeView === 'assets' },
    { id: 'mission', icon: Target, label: 'Mission', active: activeView === 'mission' },
    { id: 'knowledge', icon: BookOpen, label: 'Knowledge', active: false },
    { id: 'sandbox', icon: Beaker, label: 'Sandbox', active: activeView === 'sandbox' },
    { id: 'experiments', icon: FlaskConical, label: 'Experiments', active: activeView === 'experiments' },
    { id: 'research', icon: BarChart3, label: 'Research Baseline', active: activeView === 'research' },
  ] as const;

  return (
    <nav className={`bg-zinc-950 flex flex-col py-6 flex-shrink-0 border-r border-zinc-900 z-50 relative transition-all duration-300 ease-in-out ${isExpanded ? 'w-64 px-4' : 'w-16 items-center'}`}>
      <div className={`flex items-center w-full mb-8 ${isExpanded ? 'justify-start px-2' : 'justify-center'}`}>
        <div className="w-8 h-8 bg-zinc-800 rounded flex items-center justify-center shrink-0">
          <div className="w-3 h-3 bg-white rounded-sm" />
        </div>
        {isExpanded && (
          <span className="ml-3 text-white font-semibold tracking-wide text-sm whitespace-nowrap overflow-hidden">
            AEGIS
          </span>
        )}
      </div>

      <div className="flex-1 flex flex-col space-y-2 w-full">
        {navItems.map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={idx}
              onClick={() => {
                if (item.id === 'centre' || item.id === 'mission' || item.id === 'decisions' || item.id === 'assets' || item.id === 'sandbox' || item.id === 'experiments' || item.id === 'research') {
                  onViewChange(item.id as 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments' | 'research');
                }
              }}
              className={`w-full p-2 rounded-lg transition-colors group relative flex items-center ${
                item.active ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50'
              } ${isExpanded ? 'justify-start px-3' : 'justify-center'}`}
              title={!isExpanded ? item.label : undefined}
            >
              <Icon className="w-5 h-5 shrink-0" strokeWidth={1.5} />
              
              {isExpanded && (
                <span className="ml-3 text-sm font-medium whitespace-nowrap">
                  {item.label}
                </span>
              )}

              {/* Tooltip for collapsed state */}
              {!isExpanded && (
                <div className="absolute left-full ml-4 px-2 py-1 bg-zinc-800 text-white text-xs rounded opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap z-50">
                  {item.label}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* User Context Menu */}
      <div className="mt-auto w-full pb-4 relative">
        
        {isUserMenuOpen && (
          <div className={`absolute bottom-full mb-2 bg-zinc-900 border border-zinc-800 rounded-xl shadow-xl py-2 z-50 ${isExpanded ? 'w-full left-0' : 'w-56 left-full ml-4'}`}>
            <div className="px-3 py-2 border-b border-zinc-800 mb-1">
              <div className="text-sm font-medium text-white truncate">{authState?.user?.name || 'User'}</div>
              <div className="text-xs text-zinc-500 truncate">{authState?.user?.email || 'user@example.com'}</div>
            </div>
            
            {authState?.organization && (
              <div className="px-3 py-2 mb-1">
                <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">Current Organization</div>
                <div className="flex items-center space-x-2 text-sm text-zinc-300">
                  <Building2 className="w-3.5 h-3.5" />
                  <span className="truncate">{authState.organization.name}</span>
                </div>
              </div>
            )}

            <div className="border-t border-zinc-800 my-1"></div>

            <button 
              onClick={() => { setIsUserMenuOpen(false); onOpenProfile?.(); }}
              className="w-full text-left px-3 py-2 text-sm text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              Aegis Profile
            </button>
            <button 
              className="w-full text-left px-3 py-2 text-sm text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              Switch Organization
            </button>
            <button 
              className="w-full text-left px-3 py-2 text-sm text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              Account Settings
            </button>
            
            <div className="border-t border-zinc-800 my-1"></div>

            <button 
              onClick={() => { setIsUserMenuOpen(false); onSignOut?.(); }}
              className="w-full text-left px-3 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-zinc-800 transition-colors flex items-center"
            >
              <LogOut className="w-3.5 h-3.5 mr-2" />
              Sign out
            </button>
          </div>
        )}

        <button 
          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
          className={`w-full p-2 rounded-lg transition-colors group relative flex items-center ${isExpanded ? 'justify-start px-3' : 'justify-center'} ${isUserMenuOpen ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50'}`}
        >
          <div className="w-6 h-6 rounded bg-zinc-800 flex items-center justify-center shrink-0 border border-zinc-700">
            <span className="text-xs font-semibold text-zinc-300">
              {authState?.user?.name?.charAt(0) || 'U'}
            </span>
          </div>
          
          {isExpanded && (
            <div className="ml-3 text-left min-w-0">
              <div className="text-sm font-medium whitespace-nowrap truncate text-zinc-300 group-hover:text-white">
                {authState?.user?.name || 'User'}
              </div>
              <div className="text-xs text-zinc-500 truncate">
                {userProfile?.roles[0] || authState?.organization?.name || 'Organization'}
              </div>
            </div>
          )}
          {!isExpanded && !isUserMenuOpen && (
            <div className="absolute left-full ml-4 px-2 py-1 bg-zinc-800 text-white text-xs rounded opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap z-50">
              {authState?.user?.name || 'Profile'}
            </div>
          )}
        </button>

      </div>
        
      <div className="pt-2 border-t border-zinc-900 w-full">
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className={`w-full p-2 text-zinc-600 hover:text-zinc-400 hover:bg-zinc-900 rounded-lg transition-colors flex items-center ${isExpanded ? 'justify-end' : 'justify-center'}`}
          title={isExpanded ? "Collapse" : "Expand"}
        >
          {isExpanded ? <ChevronLeft className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
        </button>
      </div>
    </nav>
  );
}
