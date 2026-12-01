const fs = require('fs');

['reactive', 'threshold'].forEach(name => {
    let code = fs.readFileSync(`src/evaluation/policies/${name}.ts`, 'utf8');
    code = code.replace(
        "const deg = est.estimatedDegradation as number;",
        "const deg = typeof est.estimatedDegradation === 'number' ? est.estimatedDegradation : 0;"
    );
    fs.writeFileSync(`src/evaluation/policies/${name}.ts`, code);
});
