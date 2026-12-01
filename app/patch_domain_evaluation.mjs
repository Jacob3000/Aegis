import fs from 'fs';
let code = fs.readFileSync('src/domain/evaluation.ts', 'utf8');

code = code.replace(
  "export interface StateEvaluation {",
  "export interface DegradationResponse {\n    threshold: number;\n    groundTruthCrossingDay: number | null;\n    estimatedCrossingDay: number | null;\n    responseDelay: number | null;\n    falsePositive: boolean;\n    missedDetection: boolean;\n}\n\nexport interface StateEvaluation {"
);

code = code.replace(
  "validPredictions: number;\n}",
  "validPredictions: number;\n    medianError?: number;\n}"
);

code = code.replace(
  "missingSamples: number;\n        };",
  "missingSamples: number;\n            medianError?: number;\n            degradationResponses?: DegradationResponse[];\n        };"
);

fs.writeFileSync('src/domain/evaluation.ts', code);
