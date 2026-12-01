import * as fs from 'fs';
let content = fs.readFileSync('src/simulation/provider.ts', 'utf8');

if (!content.includes('async getOutcomeRecords(assetId: string)')) {
    content = content.replace(
        "async getDecisionRecords(assetId: string): Promise<DecisionRecord[]> {",
        "async getOutcomeRecords(assetId: string): Promise<OutcomeRecord[]> {\n    // Evaluate any pending outcomes before returning\n    const state = this.engine.getState();\n    this.decisionRecords.forEach(dr => {\n      const existing = this.outcomeRecords.find(o => o.decisionId === dr.recordId);\n      if (!existing && state.day - dr.simulationDay >= 20) {\n         const intervention = state.events.find(e => e.type === 'intervention_scheduled' && e.message.includes(dr.recordId))?.interventionId;\n         if (intervention) {\n             const outcome = this.outcomeEngine.evaluateOutcomeWindow(intervention, this.engine.getConfig(), state);\n             this.outcomeRecords.push(outcome);\n         }\n      }\n    });\n    return this.outcomeRecords;\n  }\n\n  async getDecisionRecords(assetId: string): Promise<DecisionRecord[]> {"
    );
    fs.writeFileSync('src/simulation/provider.ts', content);
}
