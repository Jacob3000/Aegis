const fs = require('fs');

let code = fs.readFileSync('src/evaluation/policies/predictionOnly.ts', 'utf8');
code = code.replace(
    /horizon14\?\.centralEstimate\?\.toFixed\(2\) \|\| 'N\/A'/g,
    "typeof horizon14?.centralEstimate === 'number' ? horizon14.centralEstimate.toFixed(2) : 'N/A'"
);
fs.writeFileSync('src/evaluation/policies/predictionOnly.ts', code);
