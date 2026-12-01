import fs from 'fs';
let code = fs.readFileSync('src/evaluation/engine.ts', 'utf8');

code = code.replace(
  "private calculateStateMetrics(evals: StateEvaluation[]) {",
  `private calculateDegradationResponses(gt: any[], states: any[]) {
    const thresholds = [0.25, 0.50, 0.75];
    const responses = [];

    for (const t of thresholds) {
      const gtCross = gt.find(g => g.degradation >= t);
      const estCross = states.find(s => s.estimatedDegradation >= t);

      let responseDelay = null;
      let falsePositive = false;
      let missedDetection = false;

      const gtDay = gtCross ? gtCross.day : null;
      const estDay = estCross ? estCross.day : null;

      if (gtDay !== null && estDay !== null) {
         responseDelay = estDay - gtDay;
      } else if (gtDay === null && estDay !== null) {
         falsePositive = true;
      } else if (gtDay !== null && estDay === null) {
         missedDetection = true;
      }

      responses.push({
        threshold: t,
        groundTruthCrossingDay: gtDay,
        estimatedCrossingDay: estDay,
        responseDelay,
        falsePositive,
        missedDetection
      });
    }
    return responses;
  }

  private calculateStateMetrics(evals: StateEvaluation[]) {`
);

code = code.replace(
  "const stateMetrics = this.calculateStateMetrics(stateEvals);",
  "const stateMetrics = this.calculateStateMetrics(stateEvals);\n    stateMetrics.degradationResponses = this.calculateDegradationResponses(groundTruth, stateEstimates);"
);

code = code.replace(
  "return {\n        mae: sumAbsError / evals.length,",
  `const sortedErrors = evals.map(e => e.absoluteError).sort((a, b) => a - b);
     const medianError = sortedErrors.length > 0 ? 
        (sortedErrors.length % 2 !== 0 ? sortedErrors[Math.floor(sortedErrors.length / 2)] : 
        (sortedErrors[sortedErrors.length / 2 - 1] + sortedErrors[sortedErrors.length / 2]) / 2) : 0;
     return {
        medianError,
        mae: sumAbsError / evals.length,`
);

code = code.replace(
  "return {\n        mae: sumAbsError / valid.length,",
  `const sortedErrors = valid.map(e => e.absoluteError).sort((a, b) => a - b);
     const medianError = sortedErrors.length > 0 ? 
        (sortedErrors.length % 2 !== 0 ? sortedErrors[Math.floor(sortedErrors.length / 2)] : 
        (sortedErrors[sortedErrors.length / 2 - 1] + sortedErrors[sortedErrors.length / 2]) / 2) : 0;
     return {
        medianError,
        mae: sumAbsError / valid.length,`
);

fs.writeFileSync('src/evaluation/engine.ts', code);
