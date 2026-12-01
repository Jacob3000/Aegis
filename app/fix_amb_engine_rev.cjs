const fs = require('fs');
let code = fs.readFileSync('src/evaluation/outcomeEngine.ts', 'utf8');

code = code.replace(
    "if (interventionsDuringWindow.filter(i => i.type === 'Physical Intervention').length > 1) {",
    "if (interventionsDuringWindow.length > 1) {"
);

fs.writeFileSync('src/evaluation/outcomeEngine.ts', code);
