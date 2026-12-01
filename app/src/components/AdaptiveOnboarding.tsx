import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile, TechnicalDepth, InformationStyle } from '../types';
import { CheckCircle, ArrowRight, X } from 'lucide-react';

interface AdaptiveOnboardingProps {
  initialProfile: Partial<UserProfile>;
  onComplete: (profile: UserProfile) => void;
  onCancel?: () => void;
}

export function AdaptiveOnboarding({ initialProfile, onComplete, onCancel }: AdaptiveOnboardingProps) {
  const isEditing = initialProfile?.onboardingCompleted;
  
  // Try to restore saved step if available and not editing
  const initialStep = isEditing ? 9 : (initialProfile.onboardingStep || 1);
  const [step, setStep] = useState(initialStep);
  
  const [profile, setProfile] = useState<Partial<UserProfile>>({
    roles: [],
    responsibilities: [],
    decisionAuthority: [],
    preferences: {
      technicalDepth: 'Balanced',
      informationStyle: 'Balanced',
      adaptivePresentation: true,
      learnFromInteraction: true
    },
    decisionStyle: '',
    assetContext: [],
    missionAlignmentConfirmed: false,
    ...initialProfile
  });

  // Automatically save partial progress to local storage conceptually
  // This satisfies "Preserve their progress where practical"
  useEffect(() => {
    if (!isEditing && step < 9) {
      // Create a copy of the current profile up to the current step
      const partialProfile = {
        ...profile,
        onboardingStep: step
      };
      // In a real app we'd dispatch to context or save to local storage here
      localStorage.setItem('aegis_onboarding_progress', JSON.stringify(partialProfile));
    }
  }, [profile, step, isEditing]);

  const roles = [
    'Maintenance Engineer', 'Reliability Engineer', 'Operations Engineer',
    'Asset Manager', 'Safety Engineer', 'Engineering Analyst', 
    'Engineering Lead', 'Mission Owner', 'Other'
  ];

  const responsibilities = [
    'Asset reliability', 'Maintenance', 'Operations', 'Safety',
    'Availability', 'Cost', 'Performance', 'Compliance', 'Planning', 'Decision support'
  ];

  const authorities = [
    'Inspection scheduling', 'Maintenance timing', 'Repair decisions',
    'Operational changes', 'Asset shutdown', 'Resource allocation',
    'Emergency intervention'
  ];

  const decisionStyles = [
    'Historical evidence', 'Sensor data', 'Engineering models',
    'Operational experience', 'Team input', 'Risk analysis',
    'Mission requirements', 'Combination of these'
  ];

  const toggleArrayItem = (array: string[] = [], item: string) => {
    if (array.includes(item)) {
      return array.filter(i => i !== item);
    }
    return [...array, item];
  };

  const handleNext = () => {
    if (step < 9) {
      setStep(step + 1);
    } else {
      // Clear progress
      localStorage.removeItem('aegis_onboarding_progress');
      onComplete({ 
        ...profile, 
        onboardingCompleted: true,
        onboardingStep: 9
      } as UserProfile);
    }
  };

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            {!isEditing && (
              <div className="mb-8">
                <div className="w-12 h-12 bg-zinc-900 text-white rounded-xl flex items-center justify-center mb-6">
                  <span className="font-bold text-xl">A</span>
                </div>
                <h1 className="text-3xl font-semibold text-zinc-900 tracking-tight mb-3">Welcome to Aegis</h1>
                <p className="text-zinc-600 leading-relaxed max-w-xl">
                  Aegis adapts how it presents engineering intelligence to match your responsibilities and technical preferences. Let's establish your working context.
                </p>
              </div>
            )}
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">What best describes your role?</h2>
              <p className="text-sm text-zinc-500">Select all that apply.</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {roles.map(r => (
                <button
                  key={r}
                  onClick={() => setProfile({ ...profile, roles: toggleArrayItem(profile.roles, r) })}
                  className={`px-4 py-3 text-sm font-medium rounded-lg border text-left transition-colors ${
                    profile.roles?.includes(r) ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </motion.div>
        );
      case 2:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">What are you primarily responsible for?</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {responsibilities.map(r => (
                <button
                  key={r}
                  onClick={() => setProfile({ ...profile, responsibilities: toggleArrayItem(profile.responsibilities, r) })}
                  className={`px-4 py-3 text-sm font-medium rounded-lg border text-left transition-colors ${
                    profile.responsibilities?.includes(r) ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </motion.div>
        );
      case 3:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">What decisions can you make directly?</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {authorities.map(a => (
                <button
                  key={a}
                  onClick={() => setProfile({ ...profile, decisionAuthority: toggleArrayItem(profile.decisionAuthority, a) })}
                  className={`px-4 py-3 text-sm font-medium rounded-lg border text-left transition-colors ${
                    profile.decisionAuthority?.includes(a) ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </motion.div>
        );
      case 4:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">How much technical detail do you usually want when reviewing an engineering decision?</h2>
              <p className="text-sm text-zinc-500 mb-4">You can change this anytime. Aegis will also learn from how you work.</p>
              <div className="grid grid-cols-1 gap-3">
                {(['Essential', 'Balanced', 'Detailed', 'Full Analytical'] as TechnicalDepth[]).map(depth => (
                  <button
                    key={depth}
                    onClick={() => setProfile({ ...profile, preferences: { ...profile.preferences!, technicalDepth: depth } })}
                    className={`px-5 py-4 text-sm font-medium rounded-lg border text-left transition-colors flex items-center justify-between ${
                      profile.preferences?.technicalDepth === depth ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold">{depth === 'Essential' ? 'Essential information' : depth === 'Balanced' ? 'Balanced explanation' : depth === 'Detailed' ? 'Detailed technical analysis' : 'Full analytical detail'}</span>
                    </div>
                    {profile.preferences?.technicalDepth === depth && <CheckCircle className="w-5 h-5 text-zinc-300" />}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        );
      case 5:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">When reviewing a decision, what do you usually want to see first?</h2>
              <div className="grid grid-cols-1 gap-3">
                {[
                  { value: 'Action-First', label: 'A — Recommended action' },
                  { value: 'Evidence-First', label: 'B — Evidence & reasoning' },
                  { value: 'Risk-First', label: 'C — Risk & consequences' },
                  { value: 'Analytical', label: 'D — Technical analysis' },
                  { value: 'Balanced', label: 'E — Balanced view' }
                ].map(style => (
                  <button
                    key={style.value}
                    onClick={() => setProfile({ ...profile, preferences: { ...profile.preferences!, informationStyle: style.value as InformationStyle } })}
                    className={`px-5 py-4 text-sm font-medium rounded-lg border text-left transition-colors flex items-center justify-between ${
                      profile.preferences?.informationStyle === style.value ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold">{style.label}</span>
                    </div>
                    {profile.preferences?.informationStyle === style.value && <CheckCircle className="w-5 h-5 text-zinc-300" />}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        );
      case 6:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">When making difficult decisions, what do you usually rely on most?</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-2 gap-3">
              {decisionStyles.map(s => (
                <button
                  key={s}
                  onClick={() => setProfile({ ...profile, decisionStyle: s })}
                  className={`px-4 py-3 text-sm font-medium rounded-lg border text-left transition-colors ${
                    profile.decisionStyle === s ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        );
      case 7:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">Mission Context</h2>
              <p className="text-sm text-zinc-500">The organizational mission provides context for your decisions.</p>
            </div>
            
            {profile.organizationId ? (
              <div className="bg-zinc-50 p-6 rounded-xl border border-zinc-200">
                <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-4">CURRENT MISSION</div>
                <div className="mb-6">
                  <div className="text-sm text-zinc-700">Maintain safe and reliable operation while minimizing lifecycle cost.</div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-zinc-900 mb-2">Priorities:</div>
                  <div className="flex gap-2">
                    <span className="px-2.5 py-1 bg-white border border-zinc-200 text-xs font-medium text-zinc-700 rounded">Safety</span>
                    <span className="px-2.5 py-1 bg-white border border-zinc-200 text-xs font-medium text-zinc-700 rounded">Availability</span>
                    <span className="px-2.5 py-1 bg-white border border-zinc-200 text-xs font-medium text-zinc-700 rounded">Service continuity</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-zinc-50 p-6 rounded-xl border border-zinc-200 text-center">
                <p className="text-sm text-zinc-500">No mission configured for your organization yet.</p>
              </div>
            )}
            
            <div className="pt-4">
              <h3 className="text-sm font-semibold text-zinc-900 mb-3">Does this reflect the decisions you are responsible for?</h3>
              <div className="flex gap-3">
                <button 
                  onClick={() => setProfile({...profile, missionAlignmentConfirmed: true})}
                  className={`flex-1 px-4 py-3 text-sm font-medium rounded-lg border ${profile.missionAlignmentConfirmed ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'}`}
                >
                  Yes
                </button>
                <button 
                  onClick={() => setProfile({...profile, missionAlignmentConfirmed: false})}
                  className="flex-1 px-4 py-3 text-sm font-medium rounded-lg border bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                >
                  Needs clarification
                </button>
                <button className="flex-1 px-4 py-3 text-sm font-medium rounded-lg border bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50">
                  Not applicable
                </button>
              </div>
            </div>
          </motion.div>
        );
      case 8:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">Asset Context</h2>
            </div>
            
            {/* If asset data does not exist yet, skip this step rather than creating fake assets. */}
            <div className="bg-zinc-50 p-6 rounded-xl border border-zinc-200 text-center">
              <p className="text-sm text-zinc-500">No asset assignments found. Asset context can be configured later.</p>
            </div>
            
          </motion.div>
        );
      case 9:
        return (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="text-center mb-8">
              {!isEditing && (
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8" />
                </div>
              )}
              <h2 className="text-2xl font-semibold text-zinc-900 mb-2">Your Aegis Profile</h2>
              <p className="text-sm text-zinc-500">Aegis will use this to adapt your experience without changing the underlying engineering truth.</p>
            </div>
            
            <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm space-y-5 relative">
              <button 
                onClick={() => setStep(1)}
                className="absolute top-4 right-4 text-xs font-semibold uppercase tracking-widest text-zinc-500 hover:text-zinc-900 transition-colors"
              >
                Edit
              </button>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">Role</div>
                  <div className="text-sm font-medium text-zinc-900">{profile.roles?.join(', ') || 'Not set'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">Decision style</div>
                  <div className="text-sm font-medium text-zinc-900">{profile.decisionStyle || 'Not set'}</div>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">Information Preference</div>
                  <div className="text-sm font-medium text-zinc-900">{profile.preferences?.technicalDepth}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">Primary Information</div>
                  <div className="text-sm font-medium text-zinc-900">{profile.preferences?.informationStyle.replace('-', ' ')}</div>
                </div>
              </div>
              
              <div>
                <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">Responsibilities</div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.responsibilities && profile.responsibilities.length > 0 ? profile.responsibilities.map(r => (
                    <span key={r} className="px-2 py-0.5 bg-zinc-100 text-zinc-700 text-xs rounded border border-zinc-200">{r}</span>
                  )) : <span className="text-sm text-zinc-500 italic">None selected</span>}
                </div>
              </div>
              
              <div>
                <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">Decision Authority</div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.decisionAuthority && profile.decisionAuthority.length > 0 ? profile.decisionAuthority.map(a => (
                    <span key={a} className="px-2 py-0.5 bg-emerald-50 text-emerald-800 text-xs rounded border border-emerald-100">{a}</span>
                  )) : <span className="text-sm text-zinc-500 italic">None selected</span>}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1.5">Mission</div>
                <div className="text-sm text-zinc-900">
                  {profile.organizationId ? 'Maintain safe and reliable operation while minimizing lifecycle cost.' : 'None configured'}
                </div>
              </div>
            </div>
          </motion.div>
        );
      default:
        return null;
    }
  };

  const isStepValid = () => {
    switch (step) {
      case 1: return profile.roles && profile.roles.length > 0;
      case 2: return profile.responsibilities && profile.responsibilities.length > 0;
      case 3: return profile.decisionAuthority && profile.decisionAuthority.length > 0;
      case 4: return !!profile.preferences?.technicalDepth;
      case 5: return !!profile.preferences?.informationStyle;
      case 6: return !!profile.decisionStyle;
      default: return true;
    }
  };

  return (
    <div className="fixed inset-0 bg-[#fafafa] z-50 flex flex-col">
      <div className="flex-1 flex flex-col max-w-2xl mx-auto w-full px-6 py-12 justify-center relative">
        
        {isEditing && onCancel && (
          <button 
            onClick={onCancel}
            className="absolute top-12 right-6 p-2 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Progress Indicator */}
        <div className="flex items-center space-x-2 mb-8">
          <div className="text-xs font-semibold text-zinc-400 mr-2">
            0{step} / 09
          </div>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => (
            <div key={i} className="flex-1 h-1.5 rounded-full bg-zinc-200 overflow-hidden">
              <div 
                className={`h-full bg-zinc-900 transition-all duration-500 ${i <= step ? 'w-full' : 'w-0'}`}
              />
            </div>
          ))}
        </div>
        
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm min-h-[460px] max-h-[80vh] flex flex-col relative overflow-hidden">
          <div className="flex-1 overflow-y-auto p-8 md:p-12 custom-scrollbar">
            <AnimatePresence mode="wait">
              <div key={step}>
                {renderStepContent()}
              </div>
            </AnimatePresence>
          </div>
          
          <div className="flex items-center justify-between p-6 md:px-12 border-t border-zinc-100 bg-white shrink-0">
            {step > 1 && step < 9 ? (
              <button 
                onClick={() => setStep(step - 1)}
                className="text-sm font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
              >
                Back
              </button>
            ) : (
              <div />
            )}
            
            <button 
              onClick={handleNext}
              disabled={!isStepValid()}
              className="px-6 py-2.5 bg-zinc-900 text-white rounded-lg text-sm font-medium hover:bg-zinc-800 transition-colors flex items-center shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {step === 9 ? (isEditing ? 'Save Preferences' : 'Continue to Aegis') : 'Continue'}
              {step < 9 && <ArrowRight className="w-4 h-4 ml-2" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
