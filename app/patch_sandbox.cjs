const fs = require('fs');
let code = fs.readFileSync('src/components/sandbox/SandboxScreen.tsx', 'utf8');

// 1. Import DecisionCentre
if (!code.includes("import { DecisionCentre }")) {
    code = code.replace(
        "import { OutcomeAnalysisView } from './OutcomeAnalysisView';",
        "import { OutcomeAnalysisView } from './OutcomeAnalysisView';\nimport { DecisionCentre } from './DecisionCentre';"
    );
}

// 2. Fix optional chaining in map
code = code.replace(
    /uncertaintyDrivers\.map/g,
    'uncertaintyDrivers?.map'
);
code = code.replace(
    /assumptions\.map/g,
    'assumptions?.map'
);

// 3. Fix state.events map without check (around line 428)
code = code.replace(
    /\{state\.events\.slice\(\)\.reverse\(\)\.map/g,
    '{state.events?.slice().reverse().map'
);

// 4. Also fix estimatedState?.informationGaps (around 311)
code = code.replace(
    /estimatedState\.informationGaps\?/g,
    'estimatedState?.informationGaps?'
);

fs.writeFileSync('src/components/sandbox/SandboxScreen.tsx', code);
