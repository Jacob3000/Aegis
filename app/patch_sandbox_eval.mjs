import fs from 'fs';
let code = fs.readFileSync('src/components/sandbox/SandboxScreen.tsx', 'utf8');

if (!code.includes('import { EvaluationCentre }')) {
    code = code.replace("import { DecisionCentre } from './DecisionCentre';",
    "import { DecisionCentre } from './DecisionCentre';\nimport { EvaluationCentre } from './EvaluationCentre';");
}

if (!code.includes('<EvaluationCentre')) {
    code = code.replace("</Layout>",
    "  <div className=\"max-w-4xl mx-auto px-4 sm:px-6 lg:px-8\">\n    <EvaluationCentre provider={provider} assetId=\"ast-sim-001\" />\n  </div>\n</Layout>");
}

fs.writeFileSync('src/components/sandbox/SandboxScreen.tsx', code);
