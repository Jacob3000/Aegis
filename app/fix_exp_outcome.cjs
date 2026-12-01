const fs = require('fs');
let code = fs.readFileSync('src/evaluation/comparativeExperiment.ts', 'utf8');

code = code.replace(
    "const outcome = outcomes && outcomes.length > 0 ? outcomes[0] : undefined;",
    "const outcome = outcomes && outcomes.length > 0 ? (outcomes.find(o => o.classification !== 'Attribution Ambiguous' && o.classification !== 'Stable') || outcomes[outcomes.length - 1]) : undefined;"
);

fs.writeFileSync('src/evaluation/comparativeExperiment.ts', code);
