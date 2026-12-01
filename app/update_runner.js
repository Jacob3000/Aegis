const fs = require('fs');
let code = fs.readFileSync('src/evaluation/comparativeExperiment.ts', 'utf8');

code = code.replace(
    /if \(!hasIntervened && !state\.isPaused\)/,
    "if (!state.isPaused)"
);

code = code.replace(
    /if \(recommendation\.actionType !== 'Monitor'\) \{([\s\S]*?)hasIntervened = true;\s*interventionDay = day;\s*interventionType = recommendation\.actionType;/,
    `if (recommendation.actionType !== 'Monitor') {
                            // Prevent spamming the exact same intervention every day
                            const recentlyIntervened = state.events.find(e => e.day >= day - 2 && e.type.includes('intervention'));
                            if (recentlyIntervened) continue;
                            
                            if (recommendation.actionType === 'Physical Intervention' && !hasIntervened) {
                                hasIntervened = true;
                                interventionDay = day;
                                interventionType = recommendation.actionType;
                            }`
);

fs.writeFileSync('src/evaluation/comparativeExperiment.ts', code);
