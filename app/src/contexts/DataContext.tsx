import React, { createContext, useContext, ReactNode, useState, useMemo } from 'react';
import { DataProvider } from '../domain/provider';
import { DemoDataProvider } from '../data/DemoDataProvider';
import { SimulationDataProvider } from '../simulation/provider';
import { SimulationEngine } from '../simulation/engine';
import { SimulationConfig } from '../simulation/models';

export type ProviderMode = 'demo' | 'simulation';

interface DataContextType {
  provider: DataProvider;
  mode: ProviderMode;
  setMode: (mode: ProviderMode) => void;
  simulationEngine: SimulationEngine | null;
}

const DataContext = createContext<DataContextType | null>(null);

const demoProvider = new DemoDataProvider();

const defaultConfig: SimulationConfig = {
  scenarioId: 'TURBINE-BEARING-001',
  runId: 'RUN-0001',
  seed: 12345,
  initialDegradation: 0.05,
  baseLoad: 75,
  k: 0.005,
  p: 2.0,
  noiseLevels: {
    vibration: 0.5,
    temperature: 2.0,
    speed: 15,
    load: 3.0,
    stress: 8.0,
    power: 20.0
  }
};

// Singleton engine for now to persist across re-renders
const simEngine = new SimulationEngine(defaultConfig);
const simProvider = new SimulationDataProvider(simEngine);

export function DataProviderContainer({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ProviderMode>('demo');

  const contextValue = useMemo(() => {
    return {
      provider: mode === 'demo' ? demoProvider : simProvider,
      mode,
      setMode,
      simulationEngine: simEngine
    };
  }, [mode]);

  return (
    <DataContext.Provider value={contextValue}>
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataProvider {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProviderContainer');
  }
  return context.provider;
}

export function useDataContext(): DataContextType {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useDataContext must be used within a DataProviderContainer');
  }
  return context;
}
