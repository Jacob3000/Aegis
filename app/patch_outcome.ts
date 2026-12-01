import * as fs from 'fs';
let content = fs.readFileSync('src/evaluation/outcomeEngine.ts', 'utf8');
content = content.replace('const isFollowUpSufficient = state.day >= endSimulationDay;', 'const isFollowUpSufficient = state.day > endSimulationDay;');
fs.writeFileSync('src/evaluation/outcomeEngine.ts', content);
