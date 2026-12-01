const fs = require('fs');
let code = fs.readFileSync('src/simulation/provider.ts', 'utf8');
code = code.replace(
    "const outcome = this.outcomeEngine.evaluateOutcomeWindow(intervention, state.config, state);",
    "const outcome = this.outcomeEngine.evaluateInterventionOutcome(intervention, state);"
);
fs.writeFileSync('src/simulation/provider.ts', code);
