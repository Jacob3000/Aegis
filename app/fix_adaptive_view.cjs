const fs = require('fs');
let code = fs.readFileSync('src/components/sandbox/ResearchAdaptiveView.tsx', 'utf8');
code = code.replace("aggregated[pId] = {", "aggregated[pId as string] = {");
code = code.replace("Object.keys(aggregated).map(pId =>", "Object.keys(aggregated).map((pId: string) =>");
fs.writeFileSync('src/components/sandbox/ResearchAdaptiveView.tsx', code);
