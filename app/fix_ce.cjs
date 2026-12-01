const fs = require('fs');
let ce = fs.readFileSync('src/evaluation/comparativeExperiment.ts', 'utf8');
ce = ce.replace("i.type === 'Physical Intervention' || i.interventionType === 'Physical Intervention'", "i.type === 'Physical Intervention'");
fs.writeFileSync('src/evaluation/comparativeExperiment.ts', ce);
