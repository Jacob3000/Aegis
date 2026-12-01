import fs from 'fs';
let code = fs.readFileSync('src/simulation/models.ts', 'utf8');

code = code.replace("export interface SimulationConfig {", 
`export interface SimulationConfig {
  scenarioId: string;
  runId: string;
  seed: number;
  initialDegradation: number;
  baseLoad: number;
  k: number;
  p: number;
  noiseLevels: {
    vibration: number;
    temperature: number;
    speed: number;
    load: number;
    stress: number;
    power: number;
  };
  degradationProfile?: 'Gradual' | 'Accelerating' | 'Sudden';
  suddenDegradationDay?: number;
  loadProfile?: 'Stable' | 'High';
  sensorAvailability?: {
    dropoutProbability: number;
    prolongedDropoutDay?: number;
    prolongedDropoutDuration?: number;
    targetSensors?: string[];
  };
  conflictingEvidence?: boolean;
  simulationDuration?: number;
`);

// Clean up duplicate declarations if they are now in the injected block.
// Actually, it's safer to just replace the whole interface.
fs.writeFileSync('src/simulation/models.ts', code);
