import fs from 'fs';
let code = fs.readFileSync('src/research/models.ts', 'utf8');

code = code.replace(
  "maxError: number;",
  "maxError: number;\n    medianError?: number;"
);

code = code.replace(
  "predictionMetricsByHorizon: {",
  "predictionMetricsByConfidence: {\n    [confidence: string]: PredictionMetrics;\n  };\n  \n  degradationResponseLatency: {\n    threshold: number;\n    averageDelay: number | null;\n    falsePositiveCount: number;\n    missedDetectionCount: number;\n  }[];\n  \n  predictionMetricsByHorizon: {"
);

code = code.replace(
  "divergenceCount: number;",
  "divergenceCount: number;\n    unnecessaryChangesCount: number;\n    infoRequestCount: number;\n    deferredCount: number;"
);

fs.writeFileSync('src/research/models.ts', code);
