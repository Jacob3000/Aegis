const fs = require('fs');
let du = fs.readFileSync('src/evaluation/decisionUrgency.ts', 'utf8');
du = du.replace("const increase = (typeof h14.centralEstimate === 'number' ? h14.centralEstimate : parseFloat(h14.centralEstimate)) - (typeof currentEst === 'number' ? currentEst : 0.5);", "const increase = (typeof h14.centralEstimate === 'number' ? h14.centralEstimate : 0) - (typeof currentEst === 'number' ? currentEst : 0.5);");
fs.writeFileSync('src/evaluation/decisionUrgency.ts', du);
