const fs = require('fs');
let code = fs.readFileSync('src/components/sandbox/SandboxScreen.tsx', 'utf8');

code = code.replace("import { ResearchMultiSeedView } from './ResearchMultiSeedView';", "import { ResearchMultiSeedView } from './ResearchMultiSeedView';\nimport { ResearchAdaptiveView } from './ResearchAdaptiveView';");

code = code.replace("<ResearchMultiSeedView currentConfig={state.config} />", "<ResearchMultiSeedView currentConfig={state.config} />\n        <ResearchAdaptiveView currentConfig={state.config} />");

fs.writeFileSync('src/components/sandbox/SandboxScreen.tsx', code);
