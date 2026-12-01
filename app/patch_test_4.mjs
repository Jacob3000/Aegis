import fs from 'fs';
let code = fs.readFileSync('test_stage3f.ts', 'utf8');
code = code.replace("{ day: 40, degradation: 0.3, stage: 'Moderate degradation'", 
"{ day: 40, degradation: 0.3, stage: 'Early degradation'");
fs.writeFileSync('test_stage3f.ts', code);
