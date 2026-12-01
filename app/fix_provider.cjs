const fs = require('fs');

let code = fs.readFileSync('src/simulation/provider.ts', 'utf8');

code = code.replace(
    "const intervention = state.events.find(e => e.type === 'intervention_scheduled' && e.message.includes(dr.recordId))?.interventionId;",
    "const intervention = state.activeInterventions.find(i => i.sourceDecisionId === dr.recordId)?.interventionId;"
);

fs.writeFileSync('src/simulation/provider.ts', code);
