import fs from 'fs';
let code = fs.readFileSync('test_stage3f.ts', 'utf8');
code = code.replace("{ day: 70, degradation: 0.55, stage: 'Severe degradation'", 
"{ day: 70, degradation: 0.75, stage: 'Severe degradation'");
fs.writeFileSync('test_stage3f.ts', code);
