import React, { useState, useEffect } from 'react';
import { useAppAuth } from './contexts/AuthContext';
import { GlobalNav } from './components/GlobalNav';
import { DecisionCentre } from './components/DecisionCentre';
import { DecisionWorkspace } from './components/DecisionWorkspace';
import { MissionCentre } from './components/MissionCentre';
import { DecisionsList } from './components/DecisionsList';
import { AssetExplorer } from './components/AssetExplorer';
import { EvidenceWorkspace } from './components/EvidenceWorkspace';
import { ReasoningWorkspace } from './components/ReasoningWorkspace';
import { LearningWorkspace } from './components/LearningWorkspace';
import { SandboxScreen } from './components/sandbox/SandboxScreen';
import { ExperimentScreen } from './components/experiment/ExperimentScreen';
import ResearchScreen from './components/research/ResearchScreen';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AdaptiveOnboarding } from './components/AdaptiveOnboarding';
import { AuthWelcome } from './components/AuthWelcome';
import { AuthScreen } from './components/AuthScreen';
import { OrgContextScreen } from './components/OrgContextScreen';
import { mockDecisions, mockMissionContext, mockAsset, mockEpistemicState, mockReasoningState, mockUserProfile, mockReturningProfile } from './data';
import { UserProfile, AuthState, Organization } from './types';

import { useData } from './contexts/DataContext';
import { DecisionObject, MissionContext as MissionType, AssetObject, EpistemicState, ReasoningState } from './types';


type AppView = 'welcome' | 'auth' | 'org-context' | 'onboarding' | 'centre' | 'workspace' | 'mission' | 'decisions' | 'assets' | 'epistemic' | 'reasoning' | 'learning' | 'sandbox' | 'experiments' | 'research';

export default function App() {
  const { isLoaded, userId, user, signOut } = useAppAuth();

  const [currentView, setCurrentView] = useState<AppView>('welcome');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
  
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    user: null,
    organization: null
  });

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const dataProvider = useData();
  const [decisions, setDecisions] = useState<DecisionObject[]>([]);
  const [mission, setMission] = useState<MissionType | null>(null);
  const [asset, setAsset] = useState<AssetObject | null>(null);
  const [epistemicState, setEpistemicState] = useState<EpistemicState | null>(null);
  const [reasoningState, setReasoningState] = useState<ReasoningState | null>(null);
  const [isDataLoaded, setIsDataLoaded] = useState(false);

  useEffect(() => {
    async function loadAegisData() {
      try {
        const [d, m, a, e, r] = await Promise.all([
          dataProvider.getDecisions(),
          dataProvider.getMission('mission-1'),
          dataProvider.getAsset('ast-001'),
          dataProvider.getEpistemicState('any'),
          dataProvider.getReasoningState('any')
        ]);
        setDecisions(d as any || []);
        setMission((m || mockMissionContext) as any);
        setAsset((a || mockAsset) as any);
        setEpistemicState((e || mockEpistemicState) as any);
        setReasoningState((r || mockReasoningState) as any);
      } catch (err) {
        console.error('Failed to load Aegis data:', err);
        setDecisions(mockDecisions as any);
        setMission(mockMissionContext as any);
        setAsset(mockAsset as any);
        setEpistemicState(mockEpistemicState as any);
        setReasoningState(mockReasoningState as any);
      } finally {
        setIsDataLoaded(true);
      }
    }
    loadAegisData();
  }, [dataProvider]);

  useEffect(() => {
    const handleNavigate = (e: any) => {
      if (e.detail) {
        setCurrentView(e.detail);
      }
    };
    window.addEventListener('aegis-navigate', handleNavigate);
    return () => window.removeEventListener('aegis-navigate', handleNavigate);
  }, []);


  // Sync Clerk auth state with app auth state
  useEffect(() => {
    if (isLoaded && userId && user) {
      const email = user.primaryEmailAddress?.emailAddress || 'user@example.com';
      const name = user.fullName || 'User';
      
      setAuthState(prev => ({
        ...prev,
        isAuthenticated: true,
        user: { id: userId, email, name }
      }));

      // Check Aegis user profile existence and onboarding completion
      if (currentView === 'welcome' || currentView === 'auth') {
        const savedProfileRaw = localStorage.getItem(`aegis_profile_${userId}`);
        const savedProgressRaw = localStorage.getItem('aegis_onboarding_progress');
        
        let loadedProfile = null;
        if (savedProfileRaw) {
          loadedProfile = JSON.parse(savedProfileRaw);
        } else if (savedProgressRaw) {
          loadedProfile = JSON.parse(savedProgressRaw);
          // Ensure it's for this user
          if (loadedProfile.clerkUserId !== userId) {
            loadedProfile = null;
          }
        } else if (Date.now() - (user.createdAt?.getTime() || Date.now()) > 1000 * 60 * 5) {
            // For testing: If it's an old clerk user but they don't have local storage (e.g. wiped),
            // we simulate them being a returning onboarded user
            loadedProfile = mockReturningProfile;
        }

        if (loadedProfile) {
          setUserProfile(loadedProfile);
          if (loadedProfile.onboardingCompleted) {
            setCurrentView('centre');
          } else {
            setCurrentView('onboarding');
          }
        } else {
          // New user, no profile yet. Go to onboarding
          setUserProfile({
             id: userId,
             clerkUserId: userId,
             name: name,
             email: email,
             roles: [],
             responsibilities: [],
             decisionAuthority: [],
             preferences: {
               technicalDepth: 'Balanced',
               informationStyle: 'Balanced',
               adaptivePresentation: true,
               learnFromInteraction: true
             },
             assetContext: [],
             missionAlignmentConfirmed: false,
          } as UserProfile);
          setCurrentView('onboarding');
        }
      }
    } else if (isLoaded && !userId) {
      setAuthState({ isAuthenticated: false, user: null, organization: null });
      setUserProfile(null);
      if (currentView !== 'welcome' && currentView !== 'auth') {
        setCurrentView('welcome');
      }
    }
  }, [isLoaded, userId, user, currentView]);

  const handleOnboardingComplete = (profile: UserProfile) => {
    // Save to "data layer"
    localStorage.setItem(`aegis_profile_${profile.clerkUserId || profile.id}`, JSON.stringify(profile));
    localStorage.removeItem('aegis_onboarding_progress');
    setUserProfile(profile);
    setCurrentView('centre');
  };

  const selectedDecision = decisions.find(d => d.id === selectedDecisionId);

  const handleSelectDecision = (id: string) => {
    setSelectedDecisionId(id);
    const decision = decisions.find(d => d.id === id);
    if (decision?.state === 'Learning' || decision?.state === 'Evaluated' || decision?.state === 'Outcome Observed') {
      setCurrentView('learning');
    } else {
      setCurrentView('workspace');
    }
  };

  const handleBackToCentre = () => {
    setCurrentView('centre');
    setSelectedDecisionId(null);
  };

  const handleNavChange = (view: 'centre' | 'mission' | 'decisions' | 'assets' | 'sandbox' | 'experiments' | 'research') => {
    setCurrentView(view);
    if (view !== 'centre' && view !== 'decisions' && (view as string) !== 'epistemic' && (view as string) !== 'reasoning' && (view as string) !== 'learning') {
      setSelectedDecisionId(null);
    }
  };

  const handleOrgSelected = (org: Organization) => {
    setAuthState(prev => ({ ...prev, organization: org }));
    // If it's a new user flow, go to onboarding next
    setCurrentView('onboarding');
  };

  const handleSignOut = () => {
    signOut();
  };

  if (currentView === 'welcome') {
    return (
      <AuthWelcome 
        onContinue={() => { setAuthMode('signup'); setCurrentView('auth'); }}
        onSignIn={() => { setAuthMode('signin'); setCurrentView('auth'); }}
      />
    );
  }

  if (currentView === 'auth') {
    return (
      <div className="min-h-screen bg-[#fafafa] flex flex-col font-sans text-zinc-900 justify-center py-12 px-6 items-center">
        <AuthScreen 
          initialMode={authMode}
        />
      </div>
    );
  }

  if (currentView === 'org-context') {
    return <OrgContextScreen onOrgSelected={handleOrgSelected} />;
  }

  if (currentView === 'onboarding') {
    return (
      <AdaptiveOnboarding 
        initialProfile={userProfile || mockUserProfile} 
        onComplete={handleOnboardingComplete} 
        onCancel={userProfile?.onboardingCompleted ? () => setCurrentView('centre') : undefined}
      />
    );
  }


  if (!isDataLoaded) {
    return (
      <div className="min-h-screen bg-zinc-100 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center">
          <div className="w-8 h-8 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin"></div>
          <p className="mt-4 text-zinc-500 font-medium text-sm">Loading Aegis Data...</p>
        </div>
      </div>
    );
  }

  const activeDecision = selectedDecision || decisions[0] || (mockDecisions[0] as any);

  return (
    <div className="flex h-screen w-full bg-zinc-100 overflow-hidden font-sans text-zinc-900 selection:bg-zinc-200">
      <GlobalNav 
        activeView={((currentView as string) === 'epistemic' || (currentView as string) === 'reasoning' || (currentView as string) === 'learning') ? 'workspace' : currentView as any} 
        onViewChange={handleNavChange} 
        onOpenProfile={() => setCurrentView('onboarding')}
        onSignOut={handleSignOut}
        authState={authState}
        userProfile={userProfile}
      />
      
      <ErrorBoundary fallbackTitle="View Rendering Issue" onReset={() => setCurrentView('centre')}>
        {currentView === 'centre' ? (
          <DecisionCentre 
            decisions={decisions} 
            onSelectDecision={handleSelectDecision} 
          />
        ) : currentView === 'workspace' ? (
          <DecisionWorkspace 
            decision={activeDecision} 
            userProfile={userProfile || undefined}
            onBack={handleBackToCentre}
            onViewDetails={(view) => setCurrentView(view)}
          />
        ) : currentView === 'experiments' ? (
          <ExperimentScreen />
        ) : currentView === 'research' ? (
          <ResearchScreen />
        ) : currentView === 'sandbox' ? (
          <SandboxScreen />
        ) : currentView === 'mission' ? (
          <MissionCentre mission={mission || (mockMissionContext as any)} />
        ) : currentView === 'decisions' ? (
          <DecisionsList 
            decisions={decisions}
            onSelectDecision={handleSelectDecision}
          />
        ) : currentView === 'assets' ? (
          <AssetExplorer 
            asset={asset || (mockAsset as any)}
            onNavigateToDecision={handleSelectDecision}
          />
        ) : currentView === 'epistemic' ? (
          <EvidenceWorkspace 
            decision={activeDecision}
            epistemicState={epistemicState || (mockEpistemicState as any)}
            onBack={() => setCurrentView('workspace')}
          />
        ) : currentView === 'reasoning' ? (
          <ReasoningWorkspace 
            decision={activeDecision}
            reasoningState={reasoningState || (mockReasoningState as any)}
            onBack={() => setCurrentView('workspace')}
          />
        ) : currentView === 'learning' ? (
          <LearningWorkspace 
            decision={activeDecision}
            onBack={handleBackToCentre}
          />
        ) : (
          <DecisionCentre 
            decisions={decisions} 
            onSelectDecision={handleSelectDecision} 
          />
        )}
      </ErrorBoundary>
    </div>
  );
}
