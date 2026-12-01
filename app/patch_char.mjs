import fs from 'fs';
let code = fs.readFileSync('src/research/characterisation.ts', 'utf8');

code = code.replace(
  "const scenarios = [...new Set(validRuns.map(r => r.scenarioId))];",
  "const scenarios = Array.from(new Set(validRuns.map(r => r.scenarioId)));"
);

fs.writeFileSync('src/research/characterisation.ts', code);
