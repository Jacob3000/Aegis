import fs from 'fs';

// Patch domain provider
let domainCode = fs.readFileSync('src/domain/provider.ts', 'utf8');
if (!domainCode.includes('import { GroundTruth }')) {
    domainCode = domainCode.replace("import { DecisionRecord, InformationRequest, DecisionSituation } from './decision';", 
    "import { DecisionRecord, InformationRequest, DecisionSituation } from './decision';\nimport { GroundTruth } from '../simulation/models';\nimport { EvaluationRun } from './evaluation';");
}
if (!domainCode.includes('getGroundTruthHistory')) {
    domainCode = domainCode.replace('submitFeedback?(feedback: EngineerFeedback): Promise<void>;', 
    'submitFeedback?(feedback: EngineerFeedback): Promise<void>;\n  getGroundTruthHistory?(assetId: string): Promise<GroundTruth[]>;\n  getEvaluationHistory?(assetId: string): Promise<EvaluationRun[]>;\n  saveEvaluationRun?(run: EvaluationRun): Promise<void>;');
}
fs.writeFileSync('src/domain/provider.ts', domainCode);

// Patch simulation provider
let simCode = fs.readFileSync('src/simulation/provider.ts', 'utf8');
if (!simCode.includes('import { GroundTruth }')) {
    simCode = simCode.replace("import { SimulationEngine } from './engine';", "import { SimulationEngine } from './engine';\nimport { GroundTruth } from './models';\nimport { EvaluationRun } from '../domain/evaluation';");
}
if (!simCode.includes('private evaluationRuns: EvaluationRun[] = [];')) {
    simCode = simCode.replace('private infoRequests: InformationRequest[] = [];', 'private infoRequests: InformationRequest[] = [];\n  private evaluationRuns: EvaluationRun[] = [];');
}
if (!simCode.includes('async getGroundTruthHistory')) {
    simCode += `

  async getGroundTruthHistory(assetId: string): Promise<GroundTruth[]> {
    if (assetId !== 'ast-sim-001') return [];
    return this.engine.getState().groundTruth;
  }
  
  async getEvaluationHistory(assetId: string): Promise<EvaluationRun[]> {
    return this.evaluationRuns.filter(r => r.assetId === assetId);
  }
  
  async saveEvaluationRun(run: EvaluationRun): Promise<void> {
    this.evaluationRuns.push(run);
  }
`;
}
fs.writeFileSync('src/simulation/provider.ts', simCode);
