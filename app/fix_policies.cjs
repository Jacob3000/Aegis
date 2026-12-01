const fs = require('fs');
['aegisBaseline', 'reactive', 'threshold', 'predictionOnly'].forEach(name => {
    let code = fs.readFileSync(`src/evaluation/policies/${name}.ts`, 'utf8');
    code = code.replace(/actionType = 'Maintenance'/g, "actionType = 'Physical Intervention'");
    code = code.replace(/actionType = 'Inspect'/g, "actionType = 'Information Gathering'");
    fs.writeFileSync(`src/evaluation/policies/${name}.ts`, code);
});
