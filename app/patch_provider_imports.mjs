import fs from 'fs';
let code = fs.readFileSync('src/simulation/provider.ts', 'utf8');

code = code.replace("import { StateEstimator } from '../decision/estimator';", "import { StateEstimator } from '../estimation/estimator';");
code = code.replace("import { PredictionEngine } from '../decision/predictor';", "import { PredictionEngine } from '../prediction/engine';");

fs.writeFileSync('src/simulation/provider.ts', code);
