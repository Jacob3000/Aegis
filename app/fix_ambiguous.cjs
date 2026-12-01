const fs = require('fs');
let code = fs.readFileSync('src/evaluation/comparativeExperiment.ts', 'utf8');

code = code.replace(
    "if (!isUnderMaintenance) {",
    "if (!isUnderMaintenance && !hasPhysicalIntervention) {"
);

fs.writeFileSync('src/evaluation/comparativeExperiment.ts', code);
