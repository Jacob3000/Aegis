const fs = require('fs');

let ce = fs.readFileSync('src/evaluation/comparativeExperiment.ts', 'utf8');
ce = ce.replace("i.interventionType === 'Physical Intervention'", "i.type === 'Physical Intervention'");
fs.writeFileSync('src/evaluation/comparativeExperiment.ts', ce);

let du = fs.readFileSync('src/evaluation/decisionUrgency.ts', 'utf8');
du = du.replace("const increase = h14.centralEstimate - (typeof currentEst === 'number' ? currentEst : 0.5);", "const increase = (typeof h14.centralEstimate === 'number' ? h14.centralEstimate : parseFloat(h14.centralEstimate)) - (typeof currentEst === 'number' ? currentEst : 0.5);");
fs.writeFileSync('src/evaluation/decisionUrgency.ts', du);

